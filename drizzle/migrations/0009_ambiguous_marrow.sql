CREATE TABLE `behaviorEvents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`day` text NOT NULL,
	`visitor` text NOT NULL,
	`session` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`value` integer,
	`device` text NOT NULL,
	`createdAt` integer NOT NULL
);
