ALTER TABLE `conta` ADD `fatura_inicial_cifrado` varbinary(2048);--> statement-breakpoint
ALTER TABLE `conta` ADD `fatura_inicial_vencimento` date;--> statement-breakpoint
ALTER TABLE `conta_pagar` ADD `cartao_id` char(36);--> statement-breakpoint
ALTER TABLE `conta_pagar` ADD `fatura_mes` char(7);--> statement-breakpoint
ALTER TABLE `conta_pagar` ADD CONSTRAINT `conta_pagar_fatura_unica` UNIQUE(`cartao_id`,`fatura_mes`);