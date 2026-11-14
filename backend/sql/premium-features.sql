-- Joanna 1.1: long sleep prayers and kids' bedtime prayers.
-- Run once in Supabase → SQL Editor. Safe to run again.
alter table prayer_audio drop constraint if exists prayer_audio_kind_check;
alter table prayer_audio add constraint prayer_audio_kind_check check (kind in ('night', 'morning', 'now', 'sleep', 'kids'));
