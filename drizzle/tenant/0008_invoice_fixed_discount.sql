ALTER TABLE `invoices` ADD `promotional_discount_type` enum('percentage','amount') DEFAULT 'percentage' NOT NULL;
--> statement-breakpoint
ALTER TABLE `invoices` ADD `promotional_discount_amount` decimal(12,2) DEFAULT '0.00' NOT NULL;
