import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { pickText, useLanguage } from "@/hooks/useLanguage";
import { track } from "@/lib/behavior";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Instagram,
  Linkedin,
  MessageCircle,
  Menu,
  Music2,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { getEmbedUrl } from "@/lib/video";
import WorksStack, { placeholderWorks, toStackWork, type StackWork } from "@/components/WorksStack";
import SleepyCat from "@/components/SleepyCat";
import WalkingCat from "@/components/WalkingCat";

// Where the open eyes sit on each cat image (in the image's pixels).
const PICK_CAT_EYES = [{ x: 42, y: 140, rx: 12, ry: 9 }, { x: 82, y: 128, rx: 12, ry: 9 }];
// The character's open eyes sit inside its existing eye rings.
const CHARACTER_EYES = [{ x: 158, y: 127, rx: 15, ry: 15 }, { x: 219, y: 123, rx: 15, ry: 15 }];
const heroImage = "/brand/hero.webp"; // hidden by the stylesheet; kept for the layout

type Service = {
  id: string;
  title: string;
  enTitle: string;
  subtitle: string;
  enSubtitle: string;
  details: string[];
  enDetails: string[];
  icon: string;
  image: string;
  enImage: string;
};

const services: Service[] = [
  { id: "motion", title: "إنتاج الفيديو بالذكاء الاصطناعي", enTitle: "AI video production", subtitle: "فيديوهات إبداعية وسريعة لعلامتك التجارية.", enSubtitle: "Fast, creative videos for your brand.", details: ["فيديوهات إعلانية", "محتوى سوشال ميديا", "شخصيات ثابتة (Character)", "مونتاج احترافي"], enDetails: ["Ad videos", "Social media content", "Consistent characters", "Professional editing"], icon: "▣", image: "فريمات وقصص تتحرك", enImage: "Frames and stories in motion" },
  { id: "systems", title: "الأتمتة والأنظمة الذكية", enTitle: "Smart systems & automation", subtitle: "حلول أذكى تسهّل عملك وتوفّر وقتك.", enSubtitle: "Smarter workflows that save time.", details: ["ربط واتساب للأعمال", "أنظمة مواعيد وحجوزات", "لوحات تحكم CRM", "حضور وانصراف للموظفين"], enDetails: ["WhatsApp for business", "Booking systems", "CRM dashboards", "Team attendance tools"], icon: "⚙", image: "نظام واضح، نتائج أسرع", enImage: "Clear systems, faster results" },
  { id: "branding", title: "التصميم والهويات البصرية", enTitle: "Brand identity & visual design", subtitle: "هويات كاملة وتصاميم تعكس قصتك.", enSubtitle: "Complete identities that tell your story.", details: ["شعار وهوية بصرية", "قوالب سوشال ميديا", "دليل استخدام الهوية", "تصاميم الحملات"], enDetails: ["Logo and visual identity", "Social media templates", "Brand guidelines", "Campaign design"], icon: "✎", image: "علامة لها حضور", enImage: "A brand with presence" },
  { id: "ui", title: "تصميم واجهات وتجربة المستخدم", enTitle: "UI/UX design", subtitle: "واجهات عصرية وتجربة استخدام مميزة.", enSubtitle: "Modern interfaces and effortless experiences.", details: ["تصميم مواقع ومنتجات", "تجربة مستخدم UX", "نماذج أولية تفاعلية", "نظام تصميم UI"], enDetails: ["Web and product design", "UX strategy", "Interactive prototypes", "UI design systems"], icon: "▣", image: "تجربة أسهل وأوضح", enImage: "A simpler, clearer experience" },
  { id: "consulting", title: "استشارات إبداعية", enTitle: "Creative consulting", subtitle: "من الفكرة إلى التنفيذ بخبرة حقيقية.", enSubtitle: "From idea to execution with real expertise.", details: ["جلسة اكتشاف", "توجيه للهوية", "خطة محتوى بصري", "خارطة طريق للمشروع"], enDetails: ["Discovery session", "Brand direction", "Visual content plan", "Project roadmap"], icon: "○", image: "قرار أفضل، من البداية", enImage: "Better decisions from day one" },
];

function SectionKicker({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <div className={`section-kicker ${light ? "section-kicker--light" : ""}`}><span className="kicker-dot" />{children}</div>;
}

function normalizeWhatsappNumber(value: string | null | undefined) {
  const digits = (value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return `966${digits.slice(1)}`;
  return digits;
}

export default function Home() {
  const publicData = trpc.publicContent.all.useQuery();
  // The page is taller once its content loads, so a #section link has to scroll after that.
  const isLoaded = publicData.isSuccess;
  // A reload should start at the top, not at the #section it was on, so the hash is dropped for reloads.
  useEffect(() => {
    if (!isLoaded || window.location.hash.length < 2) return;
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav?.type === "reload") {
      history.replaceState(null, "", window.location.pathname + window.location.search);
      window.scrollTo({ top: 0 });
      return;
    }
    document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [isLoaded]);
  const createLead = trpc.publicContent.createLead.useMutation({
    onSuccess: () => { setSubmitted(true); toast.success("وصلنا طلبك — سنتواصل معك قريبًا."); },
    onError: (submitError) => toast.error(submitError.message),
  });

  const [menuOpen, setMenuOpen] = useState(false);


  const phoneRef = useRef<HTMLDivElement>(null);
  const [language, setLanguage] = useLanguage();
  const [activeId, setActiveId] = useState<string | null>(null);
  // A tap works like the cat's demo: the service lights up, the details open, then the phone returns to its normal state.
  const restTimer = useRef<number | undefined>(undefined);
  // A visitor's choice stays selected until the page reloads. The page demo passes temporary = true, so its taps close again.
  const tapService = (id: string, temporary = false) => {
    if (!temporary) track("pick", `service:${id}`);
    window.clearTimeout(restTimer.current);
    setActiveId(id);
    setPhoneOpen(true);
    if (temporary) restTimer.current = window.setTimeout(() => { setActiveId(null); setPhoneOpen(false); }, 1800);
  };
  const [phoneOpen, setPhoneOpen] = useState(false);
  // On every load the first two services open and close twice, so visitors see they can be tapped. Then it stops.
  const demoTimers = useRef<number[]>([]);
  const stopDemo = () => {
    demoTimers.current.forEach(window.clearTimeout);
    demoTimers.current = [];
  };
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    [0, 1, 0, 1].forEach((index, step) => {
      demoTimers.current.push(window.setTimeout(() => {
        tapService(services[index].id, true);
        const cat = document.querySelector<HTMLElement>(".ph-cat");
        cat?.classList.add("is-hop");
        demoTimers.current.push(window.setTimeout(() => cat?.classList.remove("is-hop"), 600));
      }, 1200 + step * 2600));
    });
    return stopDemo;
  }, []);

  const [submitted, setSubmitted] = useState(false);
  const [activeTestimonial, setActiveTestimonial] = useState(0);
  const testimonialTouchStart = useRef<number | null>(null);
  const activeService = services.find((service) => service.id === activeId) ?? services[0];
  const contentMap = Object.fromEntries((publicData.data?.content ?? []).map((item) => [item.contentKey, item.contentValue]));
  const livePortfolio = publicData.data?.portfolio ?? [];
  const liveTestimonials = publicData.data?.testimonials ?? [];
  const whatsappDigits = normalizeWhatsappNumber(publicData.data?.settings?.whatsappNumber);
  const whatsappHref = whatsappDigits ? `https://wa.me/${whatsappDigits}` : "";
  const displayedTestimonial = liveTestimonials[activeTestimonial] ?? liveTestimonials[0];
  useEffect(() => {
    if (liveTestimonials.length === 0) return;
    if (activeTestimonial >= liveTestimonials.length) setActiveTestimonial(0);
    if (liveTestimonials.length < 2) return;
    const timer = window.setInterval(() => setActiveTestimonial((current) => (current + 1) % liveTestimonials.length), 3000);
    return () => window.clearInterval(timer);
  }, [liveTestimonials.length, activeTestimonial]);
  const moveTestimonial = (direction: 1 | -1) => setActiveTestimonial((current) => liveTestimonials.length ? (current + direction + liveTestimonials.length) % liveTestimonials.length : 0);
  const text = (key: string, fallback: string, english = fallback) => (isArabic ? contentMap[key] || fallback : english);
  const isArabic = language === "ar";
  // Dashboard projects fill the deck once they have descriptions; until then it shows placeholder projects.
  const stackWorks: StackWork[] = livePortfolio.some((item) => pickText(language, item.description, item.descriptionEn))
    ? livePortfolio.map((item) => toStackWork(item, language))
    : placeholderWorks(isArabic);
  const copy = isArabic ? {
    home: "الرئيسية", services: "الخدمات", work: "أعمالنا", contact: "تواصل", topbar: "نحوّل الأفكار إلى تجارب تُحرّك الأثر", places: "الرياض · جدة · عن بُعد", heroA: "أفكارك", heroB: "نصممها", heroC: "تنفّذ.", heroLead: "تحويل أفكارك إلى تصاميم وتجارب رقمية تترك أثرًا.", heroCta: "اختر ما يلهمك", sideA: "كل ما تحتاجه", sideB: "في مكان واحد", sideC: "واختيارك يحدد", sideD: "ما يظهر لك", phoneTitle: "اختر ما يهمك", more: "اعرف المزيد", start: "لنبدأ مشروعك الآن", proofKicker: "من الفكرة إلى التأثير", proofTitleA: "نصمّم لك", proofTitleB: "المساحة", proofTitleC: "لتكبر.", proofLead: "نشتغل معك من أول سؤال إلى آخر تفصيلة، حتى تكون النتيجة واضحة لك ولجمهورك.", reviewKicker: "قالوا عن التجربة", review: "سَفَر فهم فكرتنا من أول جلسة، وحوّلها إلى هوية وتجربة تشبهنا فعلًا.", contactKicker: "خلّنا نبدأ", contactTitleA: "جاهز تخلي", contactTitleB: "فكرتك تُرى؟", contactLead: "أرسل لنا تفاصيل بسيطة عن مشروعك، وسنعود لك باقتراح يناسب مرحلتك.", formTitle: "لنبنِ الشيء الصحيح", name: "الاسم الكامل", email: "البريد الإلكتروني", choose: "اختر خدمة", message: "نبذة عن المشروع", submit: "أرسل الطلب", thanks: "وصلنا طلبك.", thanksLead: "شكرًا لثقتك. سنعود إليك قريبًا لنبدأ الحديث.", newRequest: "إرسال طلب جديد", footer: "أفكار جيدة. تصاميم أفضل. أثر يدوم."
  } : {
    home: "Home", services: "Services", work: "Our work", contact: "Contact", topbar: "We turn ideas into experiences that move people", places: "Riyadh · Jeddah · Remote", heroA: "Your ideas", heroB: "We design them", heroC: "to move.", heroLead: "Turning your ideas into digital design and experiences that leave a mark.", heroCta: "Explore your direction", sideA: "Everything you need", sideB: "in one place", sideC: "Your choice decides", sideD: "what appears", phoneTitle: "Choose what matters", more: "Learn more", start: "Start your project", proofKicker: "From idea to impact", proofTitleA: "We design the", proofTitleB: "space", proofTitleC: "for you to grow.", proofLead: "From the first question to the last detail, we make the result clear for you and your audience.", reviewKicker: "What clients say", review: "SAFAR understood our idea from the first session and turned it into an identity and experience that truly feels like us.", contactKicker: "Let’s start", contactTitleA: "Ready to make", contactTitleB: "your idea seen?", contactLead: "Share a few details about your project and we’ll come back with a direction that fits your stage.", formTitle: "Let’s build the right thing", name: "Full name", email: "Email address", choose: "Choose a service", message: "Tell us about your project", submit: "Send request", thanks: "We got your request.", thanksLead: "Thanks for trusting us. We’ll be in touch soon.", newRequest: "Send another request", footer: "Good ideas. Better design. Lasting impact."
  };


  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createLead.mutate({
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? "") || undefined,
      service: String(form.get("service") ?? "") || undefined,
      message: String(form.get("message") ?? "") || undefined,
    });
  };

  return (
    <div className={`reference-site ${isArabic ? "is-arabic" : "is-english"}`} dir={isArabic ? "rtl" : "ltr"}>
      <div className="reference-topbar"><span>{copy.topbar}</span><span>{copy.places}</span></div>
      <header className="reference-header">
        <a className="reference-brand" href="#top" data-track="شعار سفر">{isArabic ? (<span className="brand-lockup"><img className="brand-badge" src="/brand/safar-badge.png" alt="" /><img className="brand-word" src="/brand/safar-logo.svg" alt="شعار سَفَر" /></span>) : <img className="reference-brand-logo" src="/brand/safar-en.webp" alt="SAFAR logo" />}</a>
        <button className="reference-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="فتح القائمة">{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
        <nav className={menuOpen ? "reference-nav is-open" : "reference-nav"}>
          <a href="#top" onClick={() => setMenuOpen(false)}>{copy.home}</a><a href="#services" onClick={() => setMenuOpen(false)}>{copy.services}</a><a href="/works" onClick={() => setMenuOpen(false)}>{copy.work}</a><a href="#about" onClick={() => setMenuOpen(false)}>{isArabic ? "من نحن" : "About"}</a><a href="#contact" onClick={() => setMenuOpen(false)}>{copy.contact}</a><a className="reference-cta header-cta" href="#contact" onClick={() => setMenuOpen(false)}>{isArabic ? "ابدأ مشروعك" : "Start a project"}</a>
          <button className="language-switch" onClick={() => setLanguage(isArabic ? "en" : "ar")} aria-label={isArabic ? "Switch to English" : "التبديل إلى العربية"}><span className={isArabic ? "active" : ""}>ع</span><i>/</i><span className={!isArabic ? "active" : ""}>EN</span></button>
        </nav>
      </header>

      <main id="top">
        <section id="services" className="reference-hero">
          <div className="reference-hero-copy">
            <div className="hand-note">Good ideas<br />work.</div>
            {isArabic ? (
              <>
                <h1>فريق إبداعي<br /><span>معك من البداية</span></h1>
                <p>نحو حلول تصميمية وتسويقية تصنع فرقًا.</p>
              </>
            ) : (
              <>
                <h1>{text("hero.a", copy.heroA)}<br /><span>{text("hero.b", copy.heroB)}</span><br />{text("hero.c", copy.heroC)}</h1>
                <div className="coral-underline" />
                <p>{text("hero.lead", copy.heroLead)}</p>
              </>
            )}
            <a className="reference-cta" href={isArabic ? "#contact" : "#services"}>{isArabic ? "ابدأ مشروعك" : copy.heroCta} <ArrowLeft size={17} /></a>
            {isArabic && <img className="hero-team-art" src="/brand/team-illustration.webp" alt="" width={1080} height={1080} />}
            <div className="pick-hint" aria-hidden="true">
              <div className="pick-cat-box" data-track="قطة الصفحة الرئيسية"><img className="pick-cat" src="/brand/cat.webp" alt="" /><SleepyCat width={257} height={212} eyes={PICK_CAT_EYES} hit={{ left: "0%", top: "0%", width: "100%", height: "100%" }} label={isArabic ? "القطة تصحى" : "Wake the cat"} /><span className="zz zz-1">z</span><span className="zz zz-2">z</span><span className="zz zz-3">Z</span></div>
              
              <span className="ph-text ph-text--mobile">{isArabic ? "اختر من الجوال" : "Pick from the phone"}</span><span className="ph-text ph-text--desktop">{isArabic ? "اختر من اللابتوب" : "Pick from the laptop"}</span>
            </div>
          </div>
          <div className="reference-hero-art phone-only-scene">
            <div className="hero-character" data-track="قطة الهيرو"><img src="/brand/hero-character.webp" alt="" /><SleepyCat width={430} height={320} eyes={CHARACTER_EYES} hit={{ left: "0%", top: "0%", width: "100%", height: "100%" }} label={isArabic ? "الشخصية تصحى" : "Wake the character"} /></div>
            <img className="hero-illustration" src={heroImage} alt={isArabic ? "رسم توضيحي لخدمات سَفَر الرقمية" : "Illustration of SAFAR digital services"} />
            <div ref={phoneRef} className={`interactive-phone ${phoneOpen ? "is-open" : ""}`} onPointerDown={stopDemo} onClick={() => setPhoneOpen((open) => !open)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") setPhoneOpen((open) => !open); }} aria-label={isArabic ? "شاشة خدمات سَفَر" : "SAFAR services screen"}>
              <div className="phone-speaker" /><div className="phone-screen"><div className="phone-header"><strong>{copy.phoneTitle}</strong><span>+</span></div><div className="phone-service-list">{services.map((service) => <Fragment key={service.id}><button key={service.id} className={`phone-service ${service.id === activeId ? "is-active" : ""}`} onClick={(event) => { event.stopPropagation(); tapService(service.id); }} aria-pressed={service.id === activeId}><span className="phone-service-icon">{service.icon}</span><span><b>{isArabic ? service.title : service.enTitle}</b><small>{isArabic ? service.subtitle : service.enSubtitle}</small></span><i className={service.id === activeId ? "is-on" : ""}><em /></i></button>{service.id === activeId && (<div className="phone-active-details"><div className="phone-detail-title"><span>{isArabic ? activeService.title : activeService.enTitle}</span><small>{isArabic ? activeService.image : activeService.enImage}</small></div><div className="phone-preview-row"><div className={`phone-preview phone-preview--${activeService.id}`} aria-hidden="true">{contentMap[`service.${activeService.id}.cover`] ? <img className="phone-preview-cover" src={contentMap[`service.${activeService.id}.cover`]} alt="" /> : activeService.id === "motion" ? <i className="phone-preview-play" /> : <><i /><i /><i /></>}</div><ul>{(isArabic ? activeService.details : activeService.enDetails).slice(0, 3).map((detail) => <li key={detail}><Check size={12} />{detail}</li>)}</ul></div><a href="#contact" className="phone-more" onClick={(event) => event.stopPropagation()}>{copy.more} <ArrowLeft size={13} /></a></div>)}</Fragment>)}</div><a className="phone-cta" href="#contact" onClick={(event) => event.stopPropagation()}>{copy.start} <ArrowLeft size={14} /></a></div><div className="laptop-base" aria-hidden="true"><span className="laptop-notch" /></div>
            </div>
            <div className="art-badge art-badge--top">{isArabic ? <>فكرة<br />تتبيّن</> : <>Ideas<br />made clear</>}</div><div className="art-badge art-badge--bottom">{isArabic ? <>تصميم<br />يتحرك</> : <>Design<br />in motion</>}</div>
          </div>
                  </section>
        <div className="hero-poster-wrap"><div className="reference-hero-side"><div className="cat-frame"><img className="hero-art" src={isArabic ? "/brand/hero-poster.webp" : "/brand/hero-poster-en.webp"} alt={isArabic ? "كل ما تحتاجه في مكان واحد: ملصقات ورسومات وقطة نايمة" : "Everything you need in one place: stickers, doodles and a sleeping cat"} /><div className="poster-cat-cover" aria-hidden="true" /><WalkingCat /></div>{!isArabic && <p className="side-headline-en"><span>Everything you need</span><em>in one place ...</em></p>}</div></div>


        <section id="work" className="work-section work-section--stack">
          <div className="work-heading"><SectionKicker>{copy.work}</SectionKicker><h2>{text("work.titleA", "مشاريع تعبّر عن", "Projects that speak to")}<br /><span>{text("work.titleB", "فكرتنا.", "our idea.")}</span></h2><a className="work-page-link" href={whatsappHref ? `${whatsappHref}?text=${encodeURIComponent(isArabic ? "أبغى أشوف أعمالكم كاملة" : "I would like to see your full work")}` : "/works"} target={whatsappHref ? "_blank" : undefined} rel={whatsappHref ? "noreferrer" : undefined}>{whatsappHref ? (isArabic ? "راسلنا لرؤية أعمالنا كاملة" : "Message us for our full work") : (isArabic ? "شاهد أعمالنا كاملة" : "View all our work")}<ArrowLeft size={16} /></a></div>
          <WorksStack items={stackWorks} brandLabel={isArabic ? "سَفَر" : "SAFAR"} isArabic={isArabic} />
        </section>

          <div className="reviews-intro" aria-hidden="true"><span className="reviews-intro-line reviews-intro-line--left" /><div className="reviews-intro-copy"><span>{isArabic ? "مساحة للتجربة" : "A space for experience"}</span><h2>{isArabic ? "تقييمات عملائنا" : "Client reviews"}</h2><p>{isArabic ? "نترك الأثر… ويكمل العملاء الحكاية" : "The work leaves a mark. Our clients tell the story."}</p></div><span className="reviews-intro-line reviews-intro-line--right" /><img className="reviews-intro-illustration" src="/brand/reviews-girl-stars.webp" alt="" /></div>
          <section id="reviews" className="reference-testimonial" onTouchStart={(event) => { testimonialTouchStart.current = event.changedTouches[0]?.clientX ?? null; }} onTouchEnd={(event) => { const start = testimonialTouchStart.current; testimonialTouchStart.current = null; if (start == null) return; const delta = event.changedTouches[0]?.clientX - start; if (Math.abs(delta) > 35) moveTestimonial(delta > 0 ? -1 : 1); }}><div className="quote-mark">“</div><div className="testimonial-carousel"><SectionKicker>{copy.reviewKicker}</SectionKicker><blockquote key={activeTestimonial}>{displayedTestimonial?.quote || text("review.quote", copy.review)}</blockquote><div className="testimonial-person"><span>{(displayedTestimonial?.name || "ليان").slice(0, 1)}</span><div><strong>{displayedTestimonial?.name || (isArabic ? "ليان السالم" : "Layan Al Salem")}</strong><small>{displayedTestimonial?.company || (isArabic ? "مؤسسة نواة" : "Founder, Nawa")}</small></div><b>{"★".repeat(displayedTestimonial?.rating || 5)}</b></div>{liveTestimonials.length > 1 && <div className="testimonial-controls"><button type="button" onClick={() => moveTestimonial(-1)} aria-label={isArabic ? "التقييم السابق" : "Previous testimonial"}><ChevronRight size={19} /></button><span>{String((activeTestimonial % liveTestimonials.length) + 1).padStart(2, "0")} / {String(liveTestimonials.length).padStart(2, "0")}</span><button type="button" onClick={() => moveTestimonial(1)} aria-label={isArabic ? "التقييم التالي" : "Next testimonial"}><ChevronLeft size={19} /></button></div>}</div></section>

        <section id="contact" className="reference-contact"><div className="contact-intro"><SectionKicker>{copy.contactKicker}</SectionKicker><h2>{text("contact.titleA", copy.contactTitleA)}<br /><span>{text("contact.titleB", copy.contactTitleB)}</span></h2><p>{text("contact.lead", copy.contactLead)}</p><div className="contact-links">{publicData.data?.settings?.businessEmail && <a href={`mailto:${publicData.data.settings.businessEmail}`}>{publicData.data.settings.businessEmail}</a>}{whatsappDigits && <a href={`tel:+${whatsappDigits}`}>+{whatsappDigits}</a>}{whatsappHref && <a className="whatsapp-contact-link" href={whatsappHref} target="_blank" rel="noreferrer"><MessageCircle size={17} />{isArabic ? "محادثة واتساب" : "Chat on WhatsApp"}</a>}</div></div><div className="reference-form-card">{submitted ? <div className="reference-success"><div><Check size={28} /></div><h3>{copy.thanks}</h3><p>{copy.thanksLead}</p><button className="more-link" onClick={() => setSubmitted(false)}>{copy.newRequest} <ArrowLeft size={15} /></button></div> : <form onSubmit={handleSubmit}><div className="form-card-title">{copy.formTitle} <Sparkles size={18} /></div><label>{copy.name}<input name="name" required placeholder={isArabic ? "مثال: ليان السالم" : "e.g. Layan Al Salem"} /></label><label>{copy.email}<input name="email" required type="email" placeholder="name@company.com" /></label><label>{isArabic ? "رقم الجوال" : "Phone"}<input name="phone" placeholder="05xxxxxxxx" /></label><label>{isArabic ? "الخدمة المطلوبة" : "Service needed"}<select name="service" required defaultValue=""><option value="" disabled>{copy.choose}</option>{services.map((service) => <option key={service.id} value={service.id}>{isArabic ? service.title : service.enTitle}</option>)}</select><ChevronDown className="select-chevron" size={16} /></label><label>{copy.message} <span className="optional-label">({isArabic ? "اختياري" : "optional"})</span><textarea name="message" rows={3} placeholder={isArabic ? "حدثنا عن فكرتك باختصار..." : "Tell us a little about your idea..."} /></label><button type="submit" disabled={createLead.isPending} className="reference-submit">{createLead.isPending ? "جارٍ الإرسال…" : copy.submit} <ArrowLeft size={17} /></button><small className="privacy-note">{isArabic ? "نحترم خصوصيتك ولن نشارك بياناتك." : "We respect your privacy and never share your data."}</small></form>}</div></section>
      </main>

      <div id="about" />
      <footer className="reference-footer"><div className="footer-brand">{isArabic ? (<span className="brand-lockup brand-lockup-footer"><img className="brand-badge" src="/brand/safar-badge.png" alt="" /><img className="brand-word" src="/brand/safar-logo.svg" alt="شعار سَفَر" /></span>) : <img className="footer-brand-logo" src="/brand/safar-en.webp" alt="SAFAR logo" />}</div><p>{copy.footer}</p><div className="footer-social">{publicData.data?.settings?.instagramUrl && <a href={publicData.data.settings.instagramUrl} target="_blank" rel="noreferrer" aria-label="Instagram"><Instagram size={17} /></a>}{publicData.data?.settings?.linkedinUrl && <a href={publicData.data.settings.linkedinUrl} target="_blank" rel="noreferrer" aria-label="LinkedIn"><Linkedin size={17} /></a>}{publicData.data?.settings?.tiktokUrl && <a href={publicData.data.settings.tiktokUrl} target="_blank" rel="noreferrer" aria-label="TikTok"><Music2 size={17} /></a>}{whatsappHref && <a href={whatsappHref} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle size={17} /></a>}</div><div className="footer-docs" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, margin: "18px 0", fontSize: 13, width: "100%", gridColumn: "1 / -1", textAlign: "center" }}><img src="/brand/business-center.webp" alt={isArabic ? "المركز السعودي للأعمال" : "Saudi Business Center"} style={{ height: 92, width: "auto" }} />{publicData.data?.settings?.freelanceLicenseNumber && <span>{isArabic ? "رقم وثيقة العمل الحر: " : "Freelance license no.: "}<bdi dir="ltr">{publicData.data.settings.freelanceLicenseNumber}</bdi></span>}{publicData.data?.settings?.businessCenterNumber && <span>{isArabic ? "رقم وثيقة مركز الأعمال: " : "Business center no.: "}<bdi dir="ltr">{publicData.data.settings.businessCenterNumber}</bdi></span>}</div><small>© {new Date().getFullYear()} SAFAR Studio</small></footer>
      {whatsappHref && <a className="whatsapp-float" href={whatsappHref} target="_blank" rel="noreferrer" onClick={() => track("click", "whatsapp")} aria-label={isArabic ? "تواصل معنا عبر واتساب" : "Contact us on WhatsApp"} title={isArabic ? "تواصل معنا عبر واتساب" : "Contact us on WhatsApp"}><svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><path fill="currentColor" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" /></svg></a>}
    </div>
  );
}
