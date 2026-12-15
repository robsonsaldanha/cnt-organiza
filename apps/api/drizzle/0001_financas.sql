CREATE TABLE `cartao_repasse` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`conta_id` char(36) NOT NULL,
	`membro_id` char(36) NOT NULL,
	`limite_cifrado` varbinary(2048) NOT NULL,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `cartao_repasse_id` PRIMARY KEY(`id`),
	CONSTRAINT `cartao_repasse_conta_membro` UNIQUE(`conta_id`,`membro_id`)
);
--> statement-breakpoint
CREATE TABLE `categoria` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`nome_cifrado` varbinary(2048) NOT NULL,
	`tipo` enum('despesa','receita') NOT NULL,
	`icone` varchar(40) NOT NULL,
	`cor` varchar(9) NOT NULL,
	`ordem` int NOT NULL DEFAULT 0,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `categoria_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `conta` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`dono_membro_id` char(36) NOT NULL,
	`conjunta` boolean NOT NULL DEFAULT false,
	`tipo` enum('corrente','poupanca','carteira','dinheiro','cartao_credito') NOT NULL,
	`banco` enum('nubank','itau','mercado_pago','c6','caixa','outro') NOT NULL,
	`nome_cifrado` varbinary(2048) NOT NULL,
	`saldo_inicial_cifrado` varbinary(2048) NOT NULL,
	`limite_cifrado` varbinary(2048),
	`dia_fechamento` int,
	`dia_vencimento` int,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `conta_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `conta_pagar` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`membro_id` char(36) NOT NULL,
	`descricao_cifrado` varbinary(2048) NOT NULL,
	`favorecido_cifrado` varbinary(2048),
	`categoria_id` char(36),
	`valor_cifrado` varbinary(2048),
	`vencimento` date NOT NULL,
	`status` enum('pendente','paga','descartada') NOT NULL DEFAULT 'pendente',
	`recorrencia` enum('nenhuma','mensal','anual') NOT NULL DEFAULT 'nenhuma',
	`grupo_id` char(36),
	`parcela_numero` int,
	`parcela_total` int,
	`conta_id` char(36),
	`metodo` enum('pix','boleto','credito','debito','dinheiro','transferencia'),
	`pago_por_membro_id` char(36),
	`escopo` enum('familia','individual') NOT NULL,
	`lancamento_id` char(36),
	`lembrete_dias` int NOT NULL DEFAULT 2,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `conta_pagar_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lancamento` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`membro_id` char(36) NOT NULL,
	`tipo` enum('despesa','receita','transferencia') NOT NULL,
	`valor_cifrado` varbinary(2048) NOT NULL,
	`data` date NOT NULL,
	`descricao_cifrado` varbinary(2048),
	`favorecido_cifrado` varbinary(2048),
	`categoria_id` char(36),
	`conta_id` char(36),
	`conta_destino_id` char(36),
	`escopo` enum('familia','individual') NOT NULL,
	`metodo` enum('pix','boleto','credito','debito','dinheiro','transferencia'),
	`pago_por_membro_id` char(36),
	`origem` enum('manual','notificacao','importacao','conta_pagar') NOT NULL,
	`parcela_numero` int,
	`parcela_total` int,
	`grupo_id` char(36),
	`conta_pagar_id` char(36),
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `lancamento_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sugestao` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`membro_id` char(36) NOT NULL,
	`banco` enum('nubank','itau','mercado_pago','c6','caixa','outro') NOT NULL,
	`tipo` enum('despesa','receita') NOT NULL,
	`valor_cifrado` varbinary(2048) NOT NULL,
	`estabelecimento_cifrado` varbinary(2048) NOT NULL,
	`data_hora` datetime(3) NOT NULL,
	`conta_id` char(36),
	`status` enum('pendente','confirmada','descartada') NOT NULL DEFAULT 'pendente',
	`lancamento_id` char(36),
	`conta_pagar_id` char(36),
	`chave_dedup` char(64) NOT NULL,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `sugestao_id` PRIMARY KEY(`id`),
	CONSTRAINT `sugestao_familia_dedup` UNIQUE(`familia_id`,`chave_dedup`)
);
--> statement-breakpoint
CREATE INDEX `categoria_familia` ON `categoria` (`familia_id`);--> statement-breakpoint
CREATE INDEX `conta_familia` ON `conta` (`familia_id`);--> statement-breakpoint
CREATE INDEX `conta_pagar_familia_vencimento` ON `conta_pagar` (`familia_id`,`vencimento`);--> statement-breakpoint
CREATE INDEX `conta_pagar_grupo` ON `conta_pagar` (`grupo_id`);--> statement-breakpoint
CREATE INDEX `lancamento_familia_data` ON `lancamento` (`familia_id`,`data`);--> statement-breakpoint
CREATE INDEX `lancamento_conta` ON `lancamento` (`conta_id`);--> statement-breakpoint
CREATE INDEX `lancamento_conta_destino` ON `lancamento` (`conta_destino_id`);--> statement-breakpoint
CREATE INDEX `lancamento_grupo` ON `lancamento` (`grupo_id`);--> statement-breakpoint
CREATE INDEX `sugestao_familia_status` ON `sugestao` (`familia_id`,`status`);