ALTER TABLE `events` ADD `tokens` integer;--> statement-breakpoint
CREATE INDEX `org_time` ON `events` (`org`,`at`);