-- „RDL“ ist der gängige Name im Studio – damit die Suche ihn findet.
update public.exercises set name = 'Rumänisches Kreuzheben (RDL)' where user_id is null and name = 'Rumänisches Kreuzheben';
update public.exercises set name = 'Rumänisches Kreuzheben (RDL, Kurzhantel)' where user_id is null and name = 'Rumänisches Kreuzheben (Kurzhantel)';
update public.exercises set name = 'Rumänisches Kreuzheben einbeinig (RDL)' where user_id is null and name = 'Rumänisches Kreuzheben einbeinig';
update public.exercises set name = 'Gestrecktes Kreuzheben (SLDL)' where user_id is null and name = 'Gestrecktes Kreuzheben';
