// Requêtes serveur — notifications (contrat §3.7)
// Le compteur de non-lues (badge cloche) vient de meta.pagination.total
// sur une requête filtrée lu=false : aucun endpoint dédié à inventer.
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { serviceNotifications } from '../api/notifications';

export const CLES = {
  notifications: (filtres) => ['notifications', filtres ?? {}],
  nonLues: ['notifications', 'non-lues'],
};

export function useNotifications({ lu, page = 1, taillePage = 20 } = {}) {
  return useQuery({
    queryKey: CLES.notifications({ lu, page, taillePage }),
    queryFn: () => serviceNotifications.lister({ lu, page, taillePage }),
  });
}

export function useCompteurNonLues() {
  return useQuery({
    queryKey: CLES.nonLues,
    queryFn: () => serviceNotifications.lister({ lu: false, page: 1, taillePage: 1 }),
    refetchInterval: 60000, // badge vivant, sans sur-sollicitation du serveur
    select: (rep) => rep.meta?.pagination?.total ?? 0,
  });
}

export function useMarquerLue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => serviceNotifications.marquerLue(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useToutMarquerLu() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => serviceNotifications.toutMarquerLu(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
