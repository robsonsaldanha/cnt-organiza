CREATE TABLE `tarefa` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`membro_id` char(36) NOT NULL,
	`escopo` enum('familia','individual') NOT NULL,
	`lista_id` char(36),
	`coluna_id` char(36),
	`responsavel_id` char(36),
	`titulo_cifrado` varbinary(2048) NOT NULL,
	`notas_cifrado` mediumblob,
	`prazo` date,
	`hora` char(5),
	`prioridade` enum('nenhuma','baixa','media','alta') NOT NULL DEFAULT 'nenhuma',
	`etiquetas` json NOT NULL,
	`repeticao` json,
	`lembrete_minutos` int,
	`status` enum('aberta','concluida','pulada') NOT NULL DEFAULT 'aberta',
	`concluida_em` datetime(3),
	`concluida_por_membro_id` char(36),
	`serie_id` char(36) NOT NULL,
	`proxima_id` char(36),
	`ordem` int NOT NULL DEFAULT 0,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `tarefa_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tarefa_coluna` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`lista_id` char(36) NOT NULL,
	`nome_cifrado` varbinary(2048) NOT NULL,
	`ordem` int NOT NULL DEFAULT 0,
	`concluida` boolean NOT NULL DEFAULT false,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `tarefa_coluna_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tarefa_etiqueta` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`nome_cifrado` varbinary(2048) NOT NULL,
	`cor` varchar(9) NOT NULL DEFAULT '#8e8e93',
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `tarefa_etiqueta_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tarefa_item` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`tarefa_id` char(36) NOT NULL,
	`texto_cifrado` varbinary(2048) NOT NULL,
	`feito` boolean NOT NULL DEFAULT false,
	`ordem` int NOT NULL DEFAULT 0,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `tarefa_item_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tarefa_lista` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`membro_id` char(36) NOT NULL,
	`escopo` enum('familia','individual') NOT NULL,
	`nome_cifrado` varbinary(2048) NOT NULL,
	`icone` varchar(40) NOT NULL DEFAULT 'list',
	`cor` varchar(9) NOT NULL DEFAULT '#007aff',
	`visao` enum('lista','kanban') NOT NULL DEFAULT 'lista',
	`ordem` int NOT NULL DEFAULT 0,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `tarefa_lista_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `tarefa_familia_status` ON `tarefa` (`familia_id`,`status`);--> statement-breakpoint
CREATE INDEX `tarefa_lista` ON `tarefa` (`lista_id`);--> statement-breakpoint
CREATE INDEX `tarefa_serie` ON `tarefa` (`serie_id`);--> statement-breakpoint
CREATE INDEX `tarefa_coluna_lista` ON `tarefa_coluna` (`lista_id`);--> statement-breakpoint
CREATE INDEX `tarefa_etiqueta_familia` ON `tarefa_etiqueta` (`familia_id`);--> statement-breakpoint
CREATE INDEX `tarefa_item_tarefa` ON `tarefa_item` (`tarefa_id`);--> statement-breakpoint
CREATE INDEX `tarefa_lista_familia` ON `tarefa_lista` (`familia_id`);