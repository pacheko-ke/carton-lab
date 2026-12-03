ALTER TABLE "Company"
ADD COLUMN "jobSheetSeriesPrefix" TEXT NOT NULL DEFAULT 'JS';

ALTER TABLE "Company"
ADD CONSTRAINT "Company_job_sheet_series_prefix_check"
CHECK (
  char_length("jobSheetSeriesPrefix") BETWEEN 1 AND 12 AND
  "jobSheetSeriesPrefix" ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'
);
