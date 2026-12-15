CREATE TABLE `ativacao_dev` (
	`id` char(36) NOT NULL,
	`codigo_hash` char(64) NOT NULL,
	`expira_em` datetime(3) NOT NULL,
	`usado_em` datetime(3),
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ativacao_dev_id` PRIMARY KEY(`id`),
	CONSTRAINT `ativacao_codigo` UNIQUE(`codigo_hash`)
);
--> statement-breakpoint
CREATE TABLE `auditoria` (
	`id` char(36) NOT NULL,
	`quando` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`usuario_id` char(36),
	`familia_id` char(36),
	`acao` enum('incluir','editar','excluir','reativar','login','login_falhou','trocar_senha','resetar_senha','visibilidade','acesso_dev','ativar_dev') NOT NULL,
	`entidade` varchar(40) NOT NULL,
	`entidade_id` char(36),
	`antes_cifrado` mediumblob,
	`depois_cifrado` mediumblob,
	`ip_hash` char(64),
	CONSTRAINT `auditoria_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `aviso` (
	`id` char(36) NOT NULL,
	`familia_id` char(36),
	`usuario_id` char(36) NOT NULL,
	`tipo` varchar(40) NOT NULL,
	`texto_cifrado` varbinary(2048) NOT NULL,
	`lido_em` datetime(3),
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `aviso_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `familia` (
	`id` char(36) NOT NULL,
	`nome_cifrado` varbinary(2048) NOT NULL,
	`chave_cifrada` varbinary(2048) NOT NULL,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `familia_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `membro` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`usuario_id` char(36) NOT NULL,
	`papel` enum('admin_familia','adulto','dependente') NOT NULL,
	`responsavel_id` char(36),
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `membro_id` PRIMARY KEY(`id`),
	CONSTRAINT `membro_familia_usuario` UNIQUE(`familia_id`,`usuario_id`)
);
--> statement-breakpoint
CREATE TABLE `sessao` (
	`id` char(36) NOT NULL,
	`usuario_id` char(36) NOT NULL,
	`refresh_hash` char(64) NOT NULL,
	`expira_em` datetime(3) NOT NULL,
	`usado_em` datetime(3),
	`revogado_em` datetime(3),
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sessao_id` PRIMARY KEY(`id`),
	CONSTRAINT `sessao_refresh` UNIQUE(`refresh_hash`)
);
--> statement-breakpoint
CREATE TABLE `usuario` (
	`id` char(36) NOT NULL,
	`email_hash` char(64) NOT NULL,
	`email_cifrado` varbinary(2048) NOT NULL,
	`nome_cifrado` varbinary(2048) NOT NULL,
	`senha_hash` varchar(255),
	`senha_temporaria` boolean NOT NULL DEFAULT false,
	`senha_expira_em` datetime(3),
	`e_dev` boolean NOT NULL DEFAULT false,
	`falhas_login` int NOT NULL DEFAULT 0,
	`bloqueado_ate` datetime(3),
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `usuario_id` PRIMARY KEY(`id`),
	CONSTRAINT `usuario_email_hash` UNIQUE(`email_hash`)
);
--> statement-breakpoint
CREATE TABLE `visibilidade` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`quem_ve_id` char(36) NOT NULL,
	`quem_e_visto_id` char(36) NOT NULL,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `visibilidade_id` PRIMARY KEY(`id`),
	CONSTRAINT `visibilidade_par` UNIQUE(`familia_id`,`quem_ve_id`,`quem_e_visto_id`)
);
--> statement-breakpoint
CREATE INDEX `auditoria_familia_quando` ON `auditoria` (`familia_id`,`quando`);--> statement-breakpoint
CREATE INDEX `auditoria_usuario_quando` ON `auditoria` (`usuario_id`,`quando`);--> statement-breakpoint
CREATE INDEX `aviso_usuario` ON `aviso` (`usuario_id`);--> statement-breakpoint
CREATE INDEX `sessao_usuario` ON `sessao` (`usuario_id`);