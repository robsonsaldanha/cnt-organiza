CREATE TABLE `compromisso` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`membro_id` char(36) NOT NULL,
	`descricao_cifrado` varbinary(2048) NOT NULL,
	`favorecido_cifrado` varbinary(2048),
	`categoria_id` char(36),
	`valor_cifrado` varbinary(2048),
	`tipo` enum('unico','parcelado','recorrente') NOT NULL,
	`periodicidade` enum('mensal','anual') NOT NULL DEFAULT 'mensal',
	`parcelas` int,
	`ao_terminar` enum('encerrar','renovar','reajustar') NOT NULL DEFAULT 'encerrar',
	`ciclo` int NOT NULL DEFAULT 1,
	`inicio` date NOT NULL,
	`gerar_desde` date NOT NULL,
	`inicio_ciclo` date NOT NULL,
	`precisa_valor` boolean NOT NULL DEFAULT false,
	`status` enum('ativo','encerrado') NOT NULL DEFAULT 'ativo',
	`conta_id` char(36),
	`metodo` enum('pix','boleto','credito','debito','dinheiro','transferencia'),
	`pago_por_membro_id` char(36),
	`escopo` enum('familia','individual') NOT NULL,
	`lembrete_dias` int NOT NULL DEFAULT 2,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `compromisso_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `compromisso_valor` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`compromisso_id` char(36) NOT NULL,
	`ciclo` int NOT NULL,
	`desde` date NOT NULL,
	`valor_cifrado` varbinary(2048) NOT NULL,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `compromisso_valor_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `conta_pagar` ADD `compromisso_id` char(36);--> statement-breakpoint
ALTER TABLE `conta_pagar` ADD `ciclo` int;--> statement-breakpoint
ALTER TABLE `conta_pagar` ADD CONSTRAINT `conta_pagar_compromisso_unico` UNIQUE(`compromisso_id`,`ciclo`,`parcela_numero`);--> statement-breakpoint
CREATE INDEX `compromisso_familia` ON `compromisso` (`familia_id`,`status`);--> statement-breakpoint
CREATE INDEX `compromisso_valor_compromisso` ON `compromisso_valor` (`compromisso_id`);