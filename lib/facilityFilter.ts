/**
 * The map data also tags shops, yoga studios and animal hospitals as "hospital" or "clinic".
 * SQL condition that keeps only places that treat people. `col` is a column name from our own code.
 */
export function treatsPeopleSql(col: string): string {
  return `NOT (${col} ~* 'veterin|\\mpashu\\M|\\manimal'
    OR (${col} ~* 'yoga|\\mstores?\\M|chemist|opticals?\\M|dawaiya|dava ?khana|\\mgym\\M|pharmacy'
        AND ${col} !~* 'hospital|clinic|\\mchc\\M|\\mphc\\M|nursing|eye care'))`;
}

/** Other systems of medicine: real clinics, but not where a surgery or a specialist visit happens. */
export const OTHER_MEDICINE = /homoeo|homeo|ayurved|unani|naturopath|nature cure|yoga|panchkarm|होम्योपैथ|आयुर्वेद/i;
