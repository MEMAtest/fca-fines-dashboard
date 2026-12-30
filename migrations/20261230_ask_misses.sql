-- Questions Ask could not answer or only partly understood, kept for 90 days, and a daily count of all questions.
-- Nothing here says who asked: no address, account, browser or time of day. Idempotent.
CREATE TABLE IF NOT EXISTS public.ask_misses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asked_on date NOT NULL,
  question text NOT NULL CHECK (length(question) <= 240),
  outcome text NOT NULL CHECK (outcome IN ('not_answered', 'partly')),
  why text NOT NULL CHECK (length(why) <= 400)
);
CREATE INDEX IF NOT EXISTS ask_misses_asked_on_idx ON public.ask_misses (asked_on);

CREATE TABLE IF NOT EXISTS public.ask_daily_counts (
  asked_on date NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('answered', 'partly', 'choice', 'not_answered')),
  questions integer NOT NULL DEFAULT 0,
  PRIMARY KEY (asked_on, outcome)
);
