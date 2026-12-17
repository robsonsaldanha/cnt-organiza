CREATE TABLE `fitness_registro` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`membro_id` char(36) NOT NULL,
	`tipo` enum('perfil','medida','exercicio','ficha','sessao','alimento','diario','receita','plano','agua') NOT NULL,
	`data` date,
	`chave` varchar(40),
	`dados_cifrado` mediumblob NOT NULL,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `fitness_registro_id` PRIMARY KEY(`id`),
	CONSTRAINT `fitness_registro_chave` UNIQUE(`membro_id`,`tipo`,`chave`)
);
--> statement-breakpoint
CREATE INDEX `fitness_registro_membro` ON `fitness_registro` (`membro_id`,`tipo`,`data`);