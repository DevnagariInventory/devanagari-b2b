export const MOVEMENT_LABEL: Record<string, string> = {
  sale: "Sale",
  sale_edit: "Invoice edited",
  sale_void: "Invoice deleted",
  purchase: "Stock added",
  adjustment: "Adjustment",
  print_receipt: "Printed copies received",
  return: "Return",
  direct_sale: "Online / retail sale",
  free: "Free copy",
  damaged: "Damaged",
  entry_void: "Sale / return entry removed",
};

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
