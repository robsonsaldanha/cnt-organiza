CREATE TABLE `mercado_categoria` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`nome_cifrado` varbinary(2048) NOT NULL,
	`ordem` int NOT NULL DEFAULT 0,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `mercado_categoria_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `mercado_lista` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`nome_cifrado` varbinary(2048) NOT NULL,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `mercado_lista_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `mercado_lista_item` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`lista_id` char(36) NOT NULL,
	`produto_id` char(36) NOT NULL,
	`quantidade` double NOT NULL DEFAULT 1,
	`unidade` enum('un','kg','g','L','ml','pct','cx','dz') NOT NULL DEFAULT 'un',
	`ordem` int NOT NULL DEFAULT 0,
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `mercado_lista_item_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `mercado_produto` (
	`id` char(36) NOT NULL,
	`familia_id` char(36) NOT NULL,
	`nome_cifrado` varbinary(2048) NOT NULL,
	`categoria_id` char(36),
	`unidade` enum('un','kg','g','L','ml','pct','cx','dz') NOT NULL DEFAULT 'un',
	`criado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`criado_por` char(36),
	`atualizado_em` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`atualizado_por` char(36),
	`excluido_em` datetime(3),
	`excluido_por` char(36),
	CONSTRAINT `mercado_produto_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `tarefa` ADD `responsaveis` json;--> statement-breakpoint
UPDATE `tarefa` SET `responsaveis` = IF(`responsavel_id` IS NULL, JSON_ARRAY(), JSON_ARRAY(`responsavel_id`));--> statement-breakpoint
ALTER TABLE `tarefa` MODIFY COLUMN `responsaveis` json NOT NULL;--> statement-breakpoint
ALTER TABLE `tarefa` DROP COLUMN `responsavel_id`;--> statement-breakpoint
ALTER TABLE `tarefa` ADD `tipo` enum('comum','mercado') DEFAULT 'comum' NOT NULL;--> statement-breakpoint
ALTER TABLE `tarefa_item` ADD `produto_id` char(36);--> statement-breakpoint
ALTER TABLE `tarefa_item` ADD `quantidade` double;--> statement-breakpoint
ALTER TABLE `tarefa_item` ADD `unidade` enum('un','kg','g','L','ml','pct','cx','dz');--> statement-breakpoint
ALTER TABLE `tarefa_item` ADD `responsavel_id` char(36);--> statement-breakpoint
CREATE INDEX `mercado_categoria_familia` ON `mercado_categoria` (`familia_id`);--> statement-breakpoint
CREATE INDEX `mercado_lista_familia` ON `mercado_lista` (`familia_id`);--> statement-breakpoint
CREATE INDEX `mercado_lista_item_lista` ON `mercado_lista_item` (`lista_id`);--> statement-breakpoint
CREATE INDEX `mercado_produto_familia` ON `mercado_produto` (`familia_id`);