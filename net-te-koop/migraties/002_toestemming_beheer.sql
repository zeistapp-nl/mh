-- Toestemming die buiten het formulier om is gegeven (mail, telefoon, gesprek) en door de beheerder is vastgelegd.
alter table toestemming add column wijze text;
alter table toestemming add column toelichting text;
alter table toestemming add column vastgelegd_door text;
