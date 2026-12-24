-- Elite named journals Journal.YYMMDDhhmmss.NN.log until 2022 and Journal.YYYY-MM-DDThhmmss.NN.log since.
-- As text the old names sort after the new ones, so ordering by source put 2021-22 history after today.
-- source_order spells an old name in the new form, which makes text order chronological within a folder.
-- Keep the three expressions identical and in step with journal::journal_name_order.
ALTER TABLE journal_events ADD COLUMN source_order TEXT GENERATED ALWAYS AS (
  CASE WHEN substr(source,-27) GLOB 'Journal.[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9].[0-9][0-9].log'
  THEN substr(source,1,length(source)-19)||'20'||substr(source,-19,2)||'-'||substr(source,-17,2)||'-'||substr(source,-15,2)
       ||'T'||substr(source,-13,6)||substr(source,-7)
  ELSE source END) VIRTUAL;
CREATE INDEX journal_event_order ON journal_events(source_order,position);

ALTER TABLE journal_files ADD COLUMN source_order TEXT GENERATED ALWAYS AS (
  CASE WHEN substr(source,-27) GLOB 'Journal.[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9].[0-9][0-9].log'
  THEN substr(source,1,length(source)-19)||'20'||substr(source,-19,2)||'-'||substr(source,-17,2)||'-'||substr(source,-15,2)
       ||'T'||substr(source,-13,6)||substr(source,-7)
  ELSE source END) VIRTUAL;

ALTER TABLE checkpoints ADD COLUMN source_order TEXT GENERATED ALWAYS AS (
  CASE WHEN substr(source,-27) GLOB 'Journal.[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9].[0-9][0-9].log'
  THEN substr(source,1,length(source)-19)||'20'||substr(source,-19,2)||'-'||substr(source,-17,2)||'-'||substr(source,-15,2)
       ||'T'||substr(source,-13,6)||substr(source,-7)
  ELSE source END) VIRTUAL;

-- Replay existing history once in the new order. A new database has nothing to replay.
UPDATE journal_projection_work SET revision=revision+1
  WHERE id=1 AND EXISTS(SELECT 1 FROM journal_events);
