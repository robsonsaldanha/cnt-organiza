#!/usr/bin/env bash
# Túnel para o MySQL da VPS: porta local 3307 → 127.0.0.1:3306 na VPS.
# Usado pelos testes de integração (banco cnt_organiza_teste) e pelo desenvolvimento local.
# Requer o alias SSH "cnt-vps" na sua config (~/.ssh/config).
exec ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -L 3307:127.0.0.1:3306 cnt-vps
