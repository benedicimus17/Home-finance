-- Home-finance: конверти, розподіл доходів, річні платежі, перенос комуналки й словник голосу
-- Виключно додавання (без видалення наявних даних, входів, RLS або тригерів). Ідемпотентно.

ALTER TABLE public.household_settings
  ADD COLUMN IF NOT EXISTS budget_rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS voice_lang text NOT NULL DEFAULT 'uk';

ALTER TABLE public.household_members
  ADD COLUMN IF NOT EXISTS income_role text;

UPDATE public.household_members
   SET income_role = CASE WHEN slot = 2 THEN 'partner' ELSE 'primary' END
 WHERE income_role IS NULL;

ALTER TABLE public.recurring_payments
  ADD COLUMN IF NOT EXISTS rollover_unused boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS interval_months smallint NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS start_month text,
  ADD COLUMN IF NOT EXISTS duration_months smallint,
  ADD COLUMN IF NOT EXISTS debt_id bigint REFERENCES public.debts(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.annual_payments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (char_length(TRIM(BOTH FROM name)) > 0),
  amount_cents bigint NOT NULL CHECK (amount_cents >= 0),
  due_months smallint[] NOT NULL DEFAULT '{}'::smallint[],
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS envelope_key text,
  ADD COLUMN IF NOT EXISTS is_unplanned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS unplanned_urgent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS annual_payment_id bigint REFERENCES public.annual_payments(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.income_allocations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id bigint NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  billing_month text NOT NULL CHECK (billing_month ~ '^[0-9]{4}-[0-9]{2}$'),
  envelope_key text NOT NULL CHECK (char_length(TRIM(BOTH FROM envelope_key)) > 0),
  amount_cents bigint NOT NULL CHECK (amount_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.word_envelope_rules (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  keyword text NOT NULL UNIQUE CHECK (char_length(TRIM(BOTH FROM keyword)) > 0),
  envelope_key text NOT NULL CHECK (char_length(TRIM(BOTH FROM envelope_key)) > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS transactions_envelope_entry_date_idx
  ON public.transactions (envelope_key, entry_date DESC);

CREATE INDEX IF NOT EXISTS transactions_annual_payment_id_idx
  ON public.transactions (annual_payment_id)
  WHERE annual_payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS recurring_payments_debt_id_idx
  ON public.recurring_payments (debt_id)
  WHERE debt_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS income_allocations_billing_month_env_idx
  ON public.income_allocations (billing_month, envelope_key);

CREATE INDEX IF NOT EXISTS income_allocations_transaction_id_idx
  ON public.income_allocations (transaction_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'household_settings_voice_lang_check') THEN
    ALTER TABLE public.household_settings ADD CONSTRAINT household_settings_voice_lang_check CHECK (voice_lang IN ('uk', 'es'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'household_members_income_role_check') THEN
    ALTER TABLE public.household_members ADD CONSTRAINT household_members_income_role_check CHECK (income_role IS NULL OR income_role IN ('primary', 'partner'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recurring_payments_interval_months_check') THEN
    ALTER TABLE public.recurring_payments ADD CONSTRAINT recurring_payments_interval_months_check CHECK (interval_months >= 1);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recurring_payments_start_month_check') THEN
    ALTER TABLE public.recurring_payments ADD CONSTRAINT recurring_payments_start_month_check CHECK (start_month IS NULL OR start_month ~ '^[0-9]{4}-[0-9]{2}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recurring_payments_duration_months_check') THEN
    ALTER TABLE public.recurring_payments ADD CONSTRAINT recurring_payments_duration_months_check CHECK (duration_months IS NULL OR duration_months >= 1);
  END IF;
END $$;

ALTER TABLE public.annual_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.income_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.word_envelope_rules ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='annual_payments' AND policyname='ap_select') THEN
    CREATE POLICY ap_select ON public.annual_payments FOR SELECT TO authenticated USING ((SELECT private.is_household_member()));
    CREATE POLICY ap_insert ON public.annual_payments FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_household_member()));
    CREATE POLICY ap_update ON public.annual_payments FOR UPDATE TO authenticated USING ((SELECT private.is_household_member())) WITH CHECK ((SELECT private.is_household_member()));
    CREATE POLICY ap_delete ON public.annual_payments FOR DELETE TO authenticated USING ((SELECT private.is_household_member()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='income_allocations' AND policyname='ia_select') THEN
    CREATE POLICY ia_select ON public.income_allocations FOR SELECT TO authenticated USING ((SELECT private.is_household_member()));
    CREATE POLICY ia_insert ON public.income_allocations FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_household_member()));
    CREATE POLICY ia_update ON public.income_allocations FOR UPDATE TO authenticated USING ((SELECT private.is_household_member())) WITH CHECK ((SELECT private.is_household_member()));
    CREATE POLICY ia_delete ON public.income_allocations FOR DELETE TO authenticated USING ((SELECT private.is_household_member()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='word_envelope_rules' AND policyname='wer_select') THEN
    CREATE POLICY wer_select ON public.word_envelope_rules FOR SELECT TO authenticated USING ((SELECT private.is_household_member()));
    CREATE POLICY wer_insert ON public.word_envelope_rules FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_household_member()));
    CREATE POLICY wer_update ON public.word_envelope_rules FOR UPDATE TO authenticated USING ((SELECT private.is_household_member())) WITH CHECK ((SELECT private.is_household_member()));
    CREATE POLICY wer_delete ON public.word_envelope_rules FOR DELETE TO authenticated USING ((SELECT private.is_household_member()));
  END IF;
END $$;
