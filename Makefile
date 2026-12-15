# PlantPulse — local setup (macOS / Linux)
# Usage: make setup
#
# Prerequisites: Java 21+, PostgreSQL (psql), podman or docker, curl
# Hosts edit may prompt for sudo.

ROOT := $(abspath $(dir $(lastword $(MAKEFILE_LIST))))
SCRIPT := $(ROOT)/scripts/local-setup.sh

ACCOUNT_DOMAIN ?= localplant
ACCOUNT_EMAIL ?= owner@localplant.test
ACCOUNT_PASSWORD ?= P@ssw0rd123
ACCOUNT_COMPANY ?= Local Plant

export ACCOUNT_DOMAIN ACCOUNT_EMAIL ACCOUNT_PASSWORD ACCOUNT_COMPANY

.PHONY: help setup check deps env postgres redis hosts start stop signup frontend status

help:
	@echo "PlantPulse local targets"
	@echo ""
	@echo "  make setup      Full setup: env, Postgres, Redis, hosts, start API/worker, signup"
	@echo "  make start      Start API (:3000) + worker (:8081)"
	@echo "  make stop       Stop API + worker"
	@echo "  make signup     Signup/activate account (idempotent) + hosts"
	@echo "  make hosts      Add 127.0.0.1 \$$(ACCOUNT_DOMAIN).localhost to /etc/hosts"
	@echo "  make frontend   npm install + Vite :5173"
	@echo "  make status     Health check"
	@echo "  make check      Prerequisites"
	@echo ""
	@echo "Overrides: ACCOUNT_DOMAIN=myco ACCOUNT_EMAIL=me@myco.test make setup"
	@echo "Windows:   make.bat setup  (Administrator shell for hosts)"

setup check deps env postgres redis hosts start stop signup frontend status:
	@chmod +x "$(SCRIPT)"
	@"$(SCRIPT)" $@
