-- What the vet or pathologist said about a test: printed on the report, or told to the owner.
ALTER TABLE lab_reports ADD COLUMN vet_info TEXT;        -- printed interpretation, read from the file, JSON
ALTER TABLE lab_reports ADD COLUMN vet_note TEXT;        -- the vet's explanation as entered by the owner
ALTER TABLE lab_reports ADD COLUMN vet_note_info TEXT;   -- which results that explanation covers, JSON
