-- Les anciennes valeurs étaient des libellés (« Demain », « Vendredi 13 nov. ») :
-- les jours ISO éventuels sont conservés, tout le reste est ramené à demain.
-- (::text pour rejouer sans erreur sur une colonne déjà convertie.)
ALTER TABLE "tasks" ALTER COLUMN "due" SET DATA TYPE timestamp with time zone
USING CASE
  WHEN "due"::text ~ '^\d{4}-\d{2}-\d{2}' THEN "due"::text::timestamp with time zone
  ELSE now() + interval '1 day'
END;
