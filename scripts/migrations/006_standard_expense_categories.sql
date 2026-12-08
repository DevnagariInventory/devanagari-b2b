-- Puts the 13 standard categories into the table, so they can be edited and removed like any other.
-- Run once. Running it again would bring back standard categories that have since been removed.

alter table expense_categories add column if not exists sort_order integer not null default 1000;

insert into expense_categories (name, hindi, sort_order, created_at)
select name, hindi, sort_order, to_char(current_date, 'YYYY-MM-DD')
from (values
  ('Salary', 'कर्मचारी वेतन', 1),
  ('Printing', 'पुस्तक छपाई', 2),
  ('Transport', 'माल ढुलाई', 3),
  ('Packing', 'पैकिंग', 4),
  ('Rent', 'कार्यालय किराया', 5),
  ('Electricity', 'बिजली', 6),
  ('Marketing', 'विज्ञापन', 7),
  ('Website', 'वेबसाइट खर्च', 8),
  ('Software', 'सॉफ्टवेयर और सर्वर', 9),
  ('Courier', 'ऑनलाइन ऑर्डर डिलीवरी', 10),
  ('Professional Fees', 'CA एवं कानूनी सेवाएँ', 11),
  ('Royalty', 'लेखक रॉयल्टी', 12),
  ('Office Expenses', 'अन्य कार्यालय खर्च', 13)
) as standard (name, hindi, sort_order)
on conflict do nothing;
