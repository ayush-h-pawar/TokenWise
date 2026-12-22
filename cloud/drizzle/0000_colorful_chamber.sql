CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`org` text NOT NULL,
	`route` text NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `invites` (
	`id` text PRIMARY KEY NOT NULL,
	`org` text NOT NULL,
	`email` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `members` (
	`uid` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`org` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`keyhash` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `members_keyhash_unique` ON `members` (`keyhash`);