/** Joint conditionnellement des classes CSS (mini utilitaire maison). */
export function cx(...parties) {
  return parties.filter(Boolean).join(' ');
}
