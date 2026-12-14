-- Los nombres existentes se conservan literalmente; no se infieren ni separan apellidos.
ALTER TABLE usuarios ADD COLUMN apellido_paterno VARCHAR(150) NOT NULL DEFAULT '';
ALTER TABLE usuarios ADD COLUMN apellido_materno VARCHAR(150) NOT NULL DEFAULT '';
