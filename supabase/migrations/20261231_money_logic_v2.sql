-- Home-finance: логіка грошей v2 (Депозит, Подорож, перекази між конвертами, ідемпотентність, звірка)
-- Виключно додавання (без видалення даних, входів, RLS або тригерів). Ідемпотентно.

ALTER TABLE public.household_settings
  ADD COLUMN IF NOT EXISTS reconciled_months jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS client_request_id text,
  ADD COLUMN IF NOT EXISTS is_reconciliation boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.envelope_transfers (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  from_envelope text NOT NULL CHECK (char_length(TRIM(BOTH FROM from_envelope)) > 0),
  to_envelope text NOT NULL CHECK (char_length(TRIM(BOTH FROM to_envelope)) > 0),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  billing_month text NOT NULL CHECK (billing_month ~ '^[0-9]{4}-[0-9]{2}$'),
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  reason text NOT NULL DEFAULT 'manual',
  linked_transaction_id bigint REFERENCES public.transactions(id) ON DELETE CASCADE,
  client_request_id text,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS envelope_transfers_billing_month_idx
  ON public.envelope_transfers (billing_month, id);

CREATE INDEX IF NOT EXISTS envelope_transfers_linked_tx_idx
  ON public.envelope_transfers (linked_transaction_id)
  WHERE linked_transaction_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS transactions_client_request_id_uidx
  ON public.transactions (client_request_id)
  WHERE client_request_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS envelope_transfers_client_request_id_uidx
  ON public.envelope_transfers (client_request_id)
  WHERE client_request_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS transactions_unique_recurring_bill_uidx
  ON public.transactions (recurring_payment_id, billing_month)
  WHERE kind = 'expense' AND recurring_payment_id IS NOT NULL AND billing_month IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS transactions_unique_annual_bill_uidx
  ON public.transactions (annual_payment_id, billing_month)
  WHERE kind = 'expense' AND annual_payment_id IS NOT NULL AND billing_month IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS transactions_unique_debt_bill_uidx
  ON public.transactions (debt_id, billing_month)
  WHERE kind = 'expense' AND recurring_payment_id IS NULL AND debt_id IS NOT NULL AND billing_month IS NOT NULL;

ALTER TABLE public.envelope_transfers ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='envelope_transfers' AND policyname='et_select') THEN
    CREATE POLICY et_select ON public.envelope_transfers FOR SELECT TO authenticated USING ((SELECT private.is_household_member()));
    CREATE POLICY et_insert ON public.envelope_transfers FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_household_member()));
    CREATE POLICY et_update ON public.envelope_transfers FOR UPDATE TO authenticated USING ((SELECT private.is_household_member())) WITH CHECK ((SELECT private.is_household_member()));
    CREATE POLICY et_delete ON public.envelope_transfers FOR DELETE TO authenticated USING ((SELECT private.is_household_member()));
  END IF;
END $$;
