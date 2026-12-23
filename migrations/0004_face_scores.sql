-- The owner's own Feline Grimace Scale scores for a face photo (photos.kind = 'face'), JSON.
-- The model's first look stays in photos.observation, so the two can be compared.
ALTER TABLE photos ADD COLUMN owner_face TEXT;
