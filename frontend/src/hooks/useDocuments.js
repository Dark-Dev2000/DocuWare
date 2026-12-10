// Requêtes serveur — documents, référentiels, structure académique.
// Toutes les clés de cache TanStack Query sont centralisées ici.
import { useQuery } from '@tanstack/react-query';
import { serviceDocuments } from '../api/documents';
import { serviceStructure } from '../api/structure';
import { construireParams } from '../utils/formats';

export const clesDocuments = {
  liste: (filtres) => ['documents', 'liste', construireParams(filtres)],
  detail: (id) => ['documents', 'detail', String(id)],
  versions: (id) => ['documents', 'versions', String(id)],
  commentaires: (id, page) => ['documents', 'commentaires', String(id), page],
};

export function useDocuments(filtres = {}, options = {}) {
  return useQuery({
    queryKey: clesDocuments.liste(filtres),
    queryFn: () => serviceDocuments.lister(filtres),
    ...options,
  });
}

export function useDocument(id) {
  return useQuery({
    queryKey: clesDocuments.detail(id),
    queryFn: () => serviceDocuments.detail(id),
    enabled: id != null,
  });
}

export function useVersions(id) {
  return useQuery({
    queryKey: clesDocuments.versions(id),
    queryFn: () => serviceDocuments.versions(id),
    enabled: id != null,
  });
}

export function useCommentaires(id, page = 1) {
  return useQuery({
    queryKey: clesDocuments.commentaires(id, page),
    queryFn: () => serviceDocuments.commentaires(id, { page }),
    enabled: id != null,
  });
}

/* ---------- Structure académique (explorateur + indexation) ---------- */

export function useDepartements() {
  return useQuery({ queryKey: ['structure', 'departements'], queryFn: () => serviceStructure.departements() });
}

export function useFilieres(idDepartement) {
  return useQuery({
    queryKey: ['structure', 'filieres', idDepartement ?? null],
    queryFn: () => serviceStructure.filieres(idDepartement),
    enabled: idDepartement != null,
  });
}

export function usePromotions(idFiliere) {
  return useQuery({
    queryKey: ['structure', 'promotions', idFiliere ?? null],
    queryFn: () => serviceStructure.promotions(idFiliere),
    enabled: idFiliere != null,
  });
}

export function useModules(idFiliere) {
  return useQuery({
    queryKey: ['structure', 'modules', idFiliere ?? null],
    queryFn: () => serviceStructure.modules(idFiliere),
    enabled: idFiliere != null,
  });
}

export function useReferentiels() {
  return useQuery({ queryKey: ['structure', 'referentiels'], queryFn: () => serviceStructure.referentiels() });
}
