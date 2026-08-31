ALTER TYPE public.deposit_status ADD VALUE IF NOT EXISTS 'SUCCESSFUL';
ALTER TYPE public.deposit_status ADD VALUE IF NOT EXISTS 'FAILED';
ALTER TYPE public.deposit_status ADD VALUE IF NOT EXISTS 'CANCELLED';

ALTER TABLE public.deposits
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS provider_transaction_id text,
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'NGN',
  ADD COLUMN IF NOT EXISTS payment_type text NOT NULL DEFAULT 'wallet_deposit',
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS failure_reason text,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.deposits ALTER COLUMN bank_name DROP NOT NULL;
ALTER TABLE public.deposits ALTER COLUMN account_number DROP NOT NULL;
ALTER TABLE public.deposits ALTER COLUMN account_name DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS deposits_reference_key ON public.deposits (reference);
CREATE UNIQUE INDEX IF NOT EXISTS deposits_provider_txn_key ON public.deposits (provider, provider_transaction_id) WHERE provider_transaction_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS deposits_user_created_idx ON public.deposits (user_id, created_at DESC);