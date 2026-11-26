CREATE TABLE `encounter_specialty_data` (
	`id` varchar(36) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`deleted_at` timestamp,
	`clinical_encounter_id` varchar(36) NOT NULL,
	`specialty_id` varchar(36) NOT NULL,
	`definition_snapshot` json NOT NULL,
	`values` json NOT NULL,
	CONSTRAINT `encounter_specialty_data_id` PRIMARY KEY(`id`),
	CONSTRAINT `encounter_specialty_data_encounter_unique` UNIQUE(`clinical_encounter_id`)
);
--> statement-breakpoint
CREATE TABLE `medical_specialties` (
	`id` varchar(36) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`deleted_at` timestamp,
	`code` varchar(100) NOT NULL,
	`name` varchar(150) NOT NULL,
	`sections` json NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	CONSTRAINT `medical_specialties_id` PRIMARY KEY(`id`),
	CONSTRAINT `medical_specialties_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `staff_specialties` (
	`id` varchar(36) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`deleted_at` timestamp,
	`staff_member_id` varchar(36) NOT NULL,
	`specialty_id` varchar(36) NOT NULL,
	CONSTRAINT `staff_specialties_id` PRIMARY KEY(`id`),
	CONSTRAINT `staff_specialties_staff_specialty_unique` UNIQUE(`staff_member_id`,`specialty_id`)
);
--> statement-breakpoint
ALTER TABLE `encounter_specialty_data` ADD CONSTRAINT `encounter_specialty_encounter_fk` FOREIGN KEY (`clinical_encounter_id`) REFERENCES `clinical_encounters`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `encounter_specialty_data` ADD CONSTRAINT `encounter_specialty_specialty_fk` FOREIGN KEY (`specialty_id`) REFERENCES `medical_specialties`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `staff_specialties` ADD CONSTRAINT `staff_specialties_staff_fk` FOREIGN KEY (`staff_member_id`) REFERENCES `staff_members`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `staff_specialties` ADD CONSTRAINT `staff_specialties_specialty_fk` FOREIGN KEY (`specialty_id`) REFERENCES `medical_specialties`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `encounter_specialty_data_specialty_idx` ON `encounter_specialty_data` (`specialty_id`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `medical_specialties_active_idx` ON `medical_specialties` (`is_active`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `staff_specialties_specialty_idx` ON `staff_specialties` (`specialty_id`,`deleted_at`);