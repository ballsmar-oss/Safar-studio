import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import type { Express } from "express";
import express from "express";
import { z } from "zod";
import { behaviorEvents } from "../drizzle/schema";
import { getAdminDevice } from "./auth";
import { db } from "./db";
import { ENV } from "./env";
import { allowRequest } from "./rate-limit";

const dayOf = (date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(date);

// Long digit runs (phone numbers, order numbers) are hidden before anything is stored.
const cleanLabel = (text: string) => text.replace(/\d{4,}/g, "…").replace(/\s+/g, " ").trim().slice(0, 80);

const eventInput = z.object({
  kind: z.enum(["view", "pick", "open", "click", "time", "tap"]),
  name: z.string().min(1).max(120).regex(/^[\w:./-]+$/),
  session: z.string().regex(/^[a-z0-9]{8,40}$/),
  value: z.number().int().min(0).max(3600000).optional(),
  label: z.string().max(200).optional(),
  // Taps: position as a share of the page (0 to 1000) and the page height in pixels.
  x: z.number().int().min(0).max(1000).optional(),
  y: z.number().int().min(0).max(1000).optional(),
  pageHeight: z.number().int().min(100).max(50000).optional(),
}).refine((e) => e.kind !== "tap" || (e.x !== undefined && e.y !== undefined && e.pageHeight !== undefined), "tap needs a position");

const RETENTION_DAYS = 90;

// Public endpoint: the site sends one small event per action. The owner's admin browser is not counted.
export function registerBehaviorRoute(app: Express) {
  app.post("/api/behavior", express.json({ limit: "2kb" }), (req, res) => {
    if (getAdminDevice(req)) return res.status(204).end();
    const ip = req.ip ?? "unknown";
    if (!allowRequest(`behavior:${ip}`, 240, 60 * 1000)) return res.status(429).end();
    const parsed = eventInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).end();
    const { kind, name, session, value, label, x, y, pageHeight } = parsed.data;
    const day = dayOf();
    const ua = String(req.headers["user-agent"] ?? "");
    const visitor = createHash("sha256").update(`${ENV.settingsSecret}|${day}|${ip}|${ua}`).digest("hex").slice(0, 24);
    const device = /Mobi|Android|iPhone|iPad/i.test(ua) ? "mobile" : "desktop";
    db.insert(behaviorEvents).values({
      day, visitor, session, kind, name, value: value ?? null,
      label: label ? cleanLabel(label) : null, x: x ?? null, y: y ?? null, pageHeight: pageHeight ?? null, device,
    }).run();
    res.status(204).end();
  });

  const prune = () => {
    const cutoff = dayOf(new Date(Date.now() - RETENTION_DAYS * 24 * 3600 * 1000));
    db.delete(behaviorEvents).where(sql`${behaviorEvents.day} < ${cutoff}`).run();
  };
  prune();
  setInterval(prune, 24 * 3600 * 1000).unref();
}

export function getBehaviorStats(days: number, page = "/") {
  const since = dayOf(new Date(Date.now() - (days - 1) * 24 * 3600 * 1000));
  const ofKind = (kind: string) => and(gte(behaviorEvents.day, since), eq(behaviorEvents.kind, kind));
  const top = (kind: string, limit: number) =>
    db.select({ name: behaviorEvents.name, count: sql<number>`count(*)` }).from(behaviorEvents)
      .where(ofKind(kind)).groupBy(behaviorEvents.name).orderBy(desc(sql`count(*)`)).limit(limit).all();

  const totals = db.select({
    views: sql<number>`count(*)`,
    visitors: sql<number>`count(distinct ${behaviorEvents.visitor})`,
    sessions: sql<number>`count(distinct ${behaviorEvents.session})`,
  }).from(behaviorEvents).where(ofKind("view")).get();

  const devices = db.select({ device: behaviorEvents.device, visitors: sql<number>`count(distinct ${behaviorEvents.visitor})` })
    .from(behaviorEvents).where(ofKind("view")).groupBy(behaviorEvents.device).all();

  const daily = db.select({
    day: behaviorEvents.day,
    views: sql<number>`count(*)`,
    visitors: sql<number>`count(distinct ${behaviorEvents.visitor})`,
  }).from(behaviorEvents).where(ofKind("view")).groupBy(behaviorEvents.day).orderBy(behaviorEvents.day).all();

  const times = db.select({
    name: behaviorEvents.name,
    seconds: sql<number>`avg(${behaviorEvents.value}) / 1000.0`,
    samples: sql<number>`count(*)`,
  }).from(behaviorEvents).where(ofKind("time")).groupBy(behaviorEvents.name).orderBy(desc(sql`count(*)`)).limit(10).all();

  // Everything tapped anywhere on the site, by page and by the element's name (the text, label or title of the button or link).
  const taps = db.select({
    page: behaviorEvents.name,
    label: sql<string>`coalesce(${behaviorEvents.label}, '')`,
    count: sql<number>`count(*)`,
    visitors: sql<number>`count(distinct ${behaviorEvents.visitor})`,
  }).from(behaviorEvents).where(ofKind("tap")).groupBy(behaviorEvents.name, behaviorEvents.label)
    .orderBy(desc(sql`count(*)`)).limit(25).all();

  const tapPages = db.select({ page: behaviorEvents.name, count: sql<number>`count(*)` }).from(behaviorEvents)
    .where(and(gte(behaviorEvents.day, since), eq(behaviorEvents.kind, "tap"))).groupBy(behaviorEvents.name)
    .orderBy(desc(sql`count(*)`)).limit(20).all();

  const heat = db.select({ x: behaviorEvents.x, y: behaviorEvents.y, pageHeight: behaviorEvents.pageHeight, device: behaviorEvents.device })
    .from(behaviorEvents).where(and(gte(behaviorEvents.day, since), inArray(behaviorEvents.kind, ["tap", "heat"]), eq(behaviorEvents.name, page)))
    .orderBy(desc(behaviorEvents.id)).limit(3000).all();

  return {
    days,
    page,
    totals: totals ?? { views: 0, visitors: 0, sessions: 0 },
    devices,
    daily,
    pages: top("view", 10),
    picks: top("pick", 15),
    opens: top("open", 10),
    clicks: top("click", 10),
    times,
    taps,
    tapPages,
    heat,
  };
}
