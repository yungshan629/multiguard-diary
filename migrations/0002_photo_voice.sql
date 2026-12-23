-- Photos, voice and one-tap answers replace weighed meals: food put down is not food eaten.
-- daily_logs.meals, daily_logs.kcal and the foods table are no longer used.
ALTER TABLE daily_logs ADD COLUMN appetite INTEGER CHECK (appetite BETWEEN 0 AND 3);  -- 0 almost none, 1 less, 2 usual, 3 more
ALTER TABLE daily_logs ADD COLUMN activity INTEGER CHECK (activity BETWEEN 0 AND 3);
ALTER TABLE photos ADD COLUMN kind TEXT NOT NULL DEFAULT 'cat';                        -- cat | bowl
ALTER TABLE photos ADD COLUMN comparison TEXT;                                         -- blind comparison with the reference photo, JSON
