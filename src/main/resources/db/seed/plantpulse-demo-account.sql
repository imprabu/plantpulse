-- PlantPulse demo seed: one ACTIVE account with related rows across Phase A tables.
-- Idempotent on accounts.domain = 'acmeplant'.
-- Sign-in: owner@acmeplant.test / P@ssw0rd123
-- Host header: acmeplant.localhost:3000
-- Password hash = AES(ECB/PKCS5) of P@ssw0rd123 with security.password.secret first 16 bytes
--   (default sampleSecretKey123 → QaeOOTUyzGenHrmZJoo+QQ==)
-- Site/device/integration IDs are DB-generated bigint identity (captured via RETURNING).

DO $$
DECLARE
  v_product_id     bigint;
  v_org_id         bigint;
  v_account_id     bigint;
  v_owner_id       bigint;
  v_admin_id       bigint;
  v_role_aa        bigint;
  v_role_admin     bigint;
  v_role_user      bigint;
  v_membership_aa  bigint;
  v_membership_adm bigint;
  v_site_id        bigint;
  v_gateway_id     bigint;
  v_analyser_id    bigint;
  v_integ_rest     bigint;
  v_integ_pcb      bigint;
  v_pwd_hash       text := 'QaeOOTUyzGenHrmZJoo+QQ==';
  v_secret_cipher  text := 'AQEBAQEBAQEBAQEBGKeJ19WkNm5FScDtUSaiRusd0cVywcdC0NtrnTdPMAKrEHBEAw==';
BEGIN
  IF EXISTS (SELECT 1 FROM accounts WHERE domain = 'acmeplant') THEN
    RAISE NOTICE 'Seed skipped: account domain acmeplant already exists';
    RETURN;
  END IF;

  SELECT id INTO v_product_id FROM products WHERE code = 'PLANTPULSE' LIMIT 1;
  IF v_product_id IS NULL THEN
    INSERT INTO products (code, name, active, updated_at)
    VALUES ('PLANTPULSE', 'PlantPulse', true, NULL)
    RETURNING id INTO v_product_id;
  ELSE
    -- Ensure JPA OffsetDateTimeStringConverter can read this column
    UPDATE products SET updated_at = NULL
    WHERE id = v_product_id AND (updated_at IS NULL OR updated_at !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T');
  END IF;

  INSERT INTO organizations (name, primary_domain, status, updated_at)
  VALUES ('Acme Plant Monitoring', 'acmeplant', 'ACTIVE', NULL)
  RETURNING id INTO v_org_id;

  INSERT INTO accounts (domain, plan, status, type, company_name, organization_id, product_id, region, updated_at)
  VALUES ('acmeplant', 'TRIAL', 'ACTIVE', 'WaterUtilities', 'Acme Plant Monitoring', v_org_id, v_product_id, 'ap-south-1', NULL)
  RETURNING id INTO v_account_id;

  INSERT INTO account_configs (account_id, config_type, config_data, created_at, updated_at, is_active)
  VALUES (v_account_id, 'GENERAL', '{"timezone":"Asia/Kolkata","locale":"en-IN"}'::json, CURRENT_TIMESTAMP, NULL, true);

  INSERT INTO users (account_id, user_name, email_address, language_pref, timezone, first_name, last_name, company_name, phone_number, status, updated_at)
  VALUES (v_account_id, 'alice.owner', 'owner@acmeplant.test', 'en', 'Asia/Kolkata', 'Alice', 'Owner', 'Acme Plant Monitoring', '+91-9876543210', 'ACTIVE', NULL)
  RETURNING id INTO v_owner_id;

  INSERT INTO users (account_id, user_name, email_address, language_pref, timezone, first_name, last_name, company_name, phone_number, status, updated_at)
  VALUES (v_account_id, 'bob.admin', 'admin@acmeplant.test', 'en', 'Asia/Kolkata', 'Bob', 'Admin', 'Acme Plant Monitoring', '+91-9876543211', 'ACTIVE', NULL)
  RETURNING id INTO v_admin_id;

  INSERT INTO user_credentials (user_profile_id, account_id, password_hash, api_key, updated_at)
  VALUES
    (v_owner_id, v_account_id, v_pwd_hash, 'seed-api-key-owner', NULL),
    (v_admin_id, v_account_id, v_pwd_hash, 'seed-api-key-admin', NULL);

  INSERT INTO roles (account_id, name, code, description, role_type, base_role_id, hierarchy_level, is_active, created_at, updated_at)
  VALUES (v_account_id, 'Account Admin', 'ACCOUNT_ADMIN', 'Account owner with full privileges across all sites', 'SYSTEM', NULL, 1, true, CURRENT_TIMESTAMP, NULL)
  RETURNING id INTO v_role_aa;

  INSERT INTO roles (account_id, name, code, description, role_type, base_role_id, hierarchy_level, is_active, created_at, updated_at)
  VALUES (v_account_id, 'Admin', 'ADMIN', 'Site-scoped administrator', 'SYSTEM', v_role_aa, 2, true, CURRENT_TIMESTAMP, NULL)
  RETURNING id INTO v_role_admin;

  INSERT INTO roles (account_id, name, code, description, role_type, base_role_id, hierarchy_level, is_active, created_at, updated_at)
  VALUES (v_account_id, 'User', 'USER', 'Read-only on assigned sites', 'SYSTEM', v_role_admin, 3, true, CURRENT_TIMESTAMP, NULL)
  RETURNING id INTO v_role_user;

  -- ACCOUNT_ADMIN: all privileges
  INSERT INTO role_privileges (role_id, privilege_id)
  SELECT v_role_aa, p.id FROM privileges p
  WHERE NOT EXISTS (
    SELECT 1 FROM role_privileges rp WHERE rp.role_id = v_role_aa AND rp.privilege_id = p.id
  );

  -- ADMIN matrix
  INSERT INTO role_privileges (role_id, privilege_id)
  SELECT v_role_admin, p.id FROM privileges p
  WHERE p.code IN (
    'user.create','user.read','user.update','user.invite','user.activate','user.suspend',
    'account.read','role.read','role.assign','member.invite','member.manage',
    'site.update','site.view','device.provision','device.view',
    'measurement.read','measurement.export','integration.view','integration.manage',
    'data.read','data.write','data.export'
  )
  AND NOT EXISTS (
    SELECT 1 FROM role_privileges rp WHERE rp.role_id = v_role_admin AND rp.privilege_id = p.id
  );

  -- USER matrix
  INSERT INTO role_privileges (role_id, privilege_id)
  SELECT v_role_user, p.id FROM privileges p
  WHERE p.code IN (
    'user.read','account.read','role.read','site.view','device.view',
    'measurement.read','integration.view','data.read'
  )
  AND NOT EXISTS (
    SELECT 1 FROM role_privileges rp WHERE rp.role_id = v_role_user AND rp.privilege_id = p.id
  );

  INSERT INTO memberships (user_id, account_id, status, created_at, invited_by, updated_at, role_id, site_scope_mode)
  VALUES (v_owner_id, v_account_id, 'ACTIVE', CURRENT_TIMESTAMP, NULL, NULL, v_role_aa, 'ALL_SITES')
  RETURNING id INTO v_membership_aa;

  INSERT INTO memberships (user_id, account_id, status, created_at, invited_by, updated_at, role_id, site_scope_mode)
  VALUES (v_admin_id, v_account_id, 'ACTIVE', CURRENT_TIMESTAMP, v_owner_id, NULL, v_role_admin, 'SELECTED')
  RETURNING id INTO v_membership_adm;

  INSERT INTO sites (account_id, code, name, timezone, status, created_at, updated_at)
  VALUES (v_account_id, 'PLANT-01', 'Main STP Plant', 'Asia/Kolkata', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  RETURNING id INTO v_site_id;

  INSERT INTO membership_sites (membership_id, site_id)
  VALUES (v_membership_adm, v_site_id);

  INSERT INTO devices (account_id, site_id, device_code, device_type, model, serial, parent_device_id, status, created_at, updated_at)
  VALUES (v_account_id, v_site_id, 'TRB142-01', 'GATEWAY', 'TRB142', 'GW-SN-001', NULL, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  RETURNING id INTO v_gateway_id;

  INSERT INTO devices (account_id, site_id, device_code, device_type, model, serial, parent_device_id, status, created_at, updated_at)
  VALUES (v_account_id, v_site_id, 'UV500-01', 'HORIBA_STP', 'UV500', 'SN-001', v_gateway_id, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  RETURNING id INTO v_analyser_id;

  INSERT INTO device_io_mappings (device_id, device_metric_parameter, internal_key, ingest_column, unit, data_type, sort_order, enabled)
  SELECT v_analyser_id, t.device_metric_parameter, t.internal_key, t.ingest_column, t.unit, t.data_type, t.sort_order, true
  FROM device_type_io_templates t
  WHERE t.device_type = 'HORIBA_STP';

  INSERT INTO integrations (account_id, name, type, push_status, lifecycle, push_mode, interval_seconds, config, created_by_user_id, created_at, updated_at)
  VALUES (v_account_id, 'Partner REST Hook', 'CUSTOM_REST', 'ACTIVE', 'ACTIVE', 'ON_EVERY_ACCEPTED', NULL,
     '{"url":"https://partner.example/hooks/telemetry","method":"POST","authType":"BEARER","timeoutMs":5000}'::jsonb,
     v_owner_id, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  RETURNING id INTO v_integ_rest;

  INSERT INTO integrations (account_id, name, type, push_status, lifecycle, push_mode, interval_seconds, config, created_by_user_id, created_at, updated_at)
  VALUES (v_account_id, 'CPCB ODAMS', 'PCB_ODAMS', 'ACTIVE', 'ACTIVE', 'PCB_15MIN', NULL,
     '{"endpoint":"https://cems.cpcb.gov.in/v1.0/industry/data","stationId":"STATION-SEED","iotDeviceId":"DEVICE-SEED","timezone":"Asia/Kolkata"}'::jsonb,
     v_owner_id, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  RETURNING id INTO v_integ_pcb;

  INSERT INTO integration_bindings (integration_id, site_code, device_code)
  VALUES
    (v_integ_rest, 'PLANT-01', NULL),
    (v_integ_pcb, 'PLANT-01', 'UV500-01');

  INSERT INTO integration_param_maps (integration_id, source_parameter, source_profile_version, target_parameter, target_unit, flag_default, enabled)
  VALUES
    (v_integ_rest, 'cod', NULL, 'cod', 'mg/L', 'U', true),
    (v_integ_rest, 'bod', NULL, 'bod', 'mg/L', 'U', true),
    (v_integ_pcb, 'cod', NULL, 'cod', 'mg/L', 'U', true),
    (v_integ_pcb, 'bod', NULL, 'bod', 'mg/L', 'U', true);

  INSERT INTO integration_secrets (integration_id, key_name, ciphertext, key_version, updated_at)
  VALUES
    (v_integ_rest, 'bearer_token', v_secret_cipher, 1, CURRENT_TIMESTAMP),
    (v_integ_pcb, 'odams_token_id', v_secret_cipher, 1, CURRENT_TIMESTAMP),
    (v_integ_pcb, 'odams_rsa_public_pem', v_secret_cipher, 1, CURRENT_TIMESTAMP);

  INSERT INTO activation_tokens (token, email_address, account_id, expires_at, used, created_at, used_at, updated_at)
  VALUES ('seed-used-activation-token-acmeplant', 'owner@acmeplant.test', v_account_id,
          CURRENT_TIMESTAMP - INTERVAL '1 day', true, CURRENT_TIMESTAMP - INTERVAL '2 days',
          CURRENT_TIMESTAMP - INTERVAL '1 day', NULL);

  -- Placeholder session (inactive) so sessions has related demo data; real JWT comes from sign-in
  INSERT INTO sessions (user_id, account_id, jwt_token, session_id, created_at, expires_at, last_accessed_at, is_active, user_agent, ip_address, client_type, updated_at, role_id)
  VALUES (v_owner_id, v_account_id, 'seed.placeholder.jwt', 'seed-session-acmeplant-owner',
          CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP - INTERVAL '1 hour',
          CURRENT_TIMESTAMP - INTERVAL '1 day', false, 'PlantPulse-Seed/1.0', '127.0.0.1', 'WEB', NULL, v_role_aa);

  RAISE NOTICE 'Seeded demo account id=% domain=acmeplant owner=% admin=% site=% gateway=% analyser=% rest=% pcb=%',
    v_account_id, v_owner_id, v_admin_id, v_site_id, v_gateway_id, v_analyser_id, v_integ_rest, v_integ_pcb;
END $$;
