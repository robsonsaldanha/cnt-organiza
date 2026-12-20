CREATE TABLE `cartao_fatura_prevista` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`conta_id` char(36) NOT NULL,
	`mes` char(7) NOT NULL,
	`valor_cifrado` varbinary(2048) NOT NULL,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `cartao_fatura_prevista_id` PRIMARY KEY(`id`),
	CONSTRAINT `cartao_fatura_prevista_conta_mes` UNIQUE(`conta_id`,`mes`)
);
