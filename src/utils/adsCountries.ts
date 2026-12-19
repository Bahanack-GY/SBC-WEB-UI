/** Countries SBC operates in, for Ads Network targeting. Empty targeting means every country. */
export const ADS_COUNTRIES = [
  { code: 'CM', label: 'Cameroun' },
  { code: 'CI', label: "Côte d'Ivoire" },
  { code: 'SN', label: 'Sénégal' },
  { code: 'BJ', label: 'Bénin' },
  { code: 'TG', label: 'Togo' },
  { code: 'BF', label: 'Burkina Faso' },
  { code: 'ML', label: 'Mali' },
  { code: 'NE', label: 'Niger' },
  { code: 'GA', label: 'Gabon' },
  { code: 'CD', label: 'RD Congo' },
  { code: 'CG', label: 'Congo' },
  { code: 'GN', label: 'Guinée' },
  { code: 'TD', label: 'Tchad' },
];

/**
 * Cities typed into the targeting field, added to those already chosen. Members
 * type several at once separated by commas, and often save without tapping
 * « Ajouter »: on prod a free ad carried the single city « Douala, Yaounde,
 * Bafoussam,buea,… », which matches nobody.
 */
export const mergeCities = (existing: string[], typed: string): string[] => {
  const next = [...existing];
  for (const part of typed.split(/[,;\n]/)) {
    const v = part.trim();
    if (v && !next.some(c => c.toLowerCase() === v.toLowerCase())) next.push(v);
  }
  return next;
};
