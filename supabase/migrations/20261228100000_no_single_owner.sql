-- The owner from before accounts is no longer needed: every trip has its user.
drop function private.is_owner();
drop table private.settings;
drop schema private;
