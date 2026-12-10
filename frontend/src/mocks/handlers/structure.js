// Handlers MSW — Référentiels académiques (contrat §3.3, 5 endpoints).
// /departements, /filieres, /promotions sont PUBLICS (A1) : ils
// alimentent le formulaire d'inscription sans authentification.
import { http } from 'msw';
import { BASE, attente, reussir, echec, exigerAuth } from '../utiles';
import { db, dbDocuments } from '../donnees';

function compteurDepartement(id) {
  // documents visibles publiquement (VALIDE) rattachés au département
  return dbDocuments.filter((d) => {
    const promo = db.promotions.find((p) => p.id === d.id_promotion);
    const filiere = promo ? db.filieres.find((f) => f.id === promo.id_filiere) : null;
    const departementDoc = d.id_departement ?? filiere?.id_departement;
    return departementDoc === id && (d.statut === 'VALIDE' || d.statut === 'ARCHIVE');
  }).length;
}

export const handlersStructure = [
  http.get(`${BASE}/departements`, async ({ request }) => {
    await attente(180);
    const liste = db.departements.map((d) => ({
      id: d.id, code: d.code, nom: d.nom, nombre_documents: compteurDepartement(d.id),
    }));
    return reussir(liste);
  }),

  http.get(`${BASE}/filieres`, async ({ request }) => {
    await attente(180);
    const url = new URL(request.url);
    const idDepartement = url.searchParams.get('id_departement');
    let liste = db.filieres;
    if (idDepartement) liste = liste.filter((f) => f.id_departement === Number(idDepartement));
    return reussir(liste.map((f) => ({
      id: f.id, code: f.code, nom: f.nom, type_cursus: f.type_cursus, id_departement: f.id_departement,
      nombre_documents: compteurDepartement(f.id_departement),
    })));
  }),

  http.get(`${BASE}/promotions`, async ({ request }) => {
    await attente(180);
    const url = new URL(request.url);
    const idFiliere = url.searchParams.get('id_filiere');
    let liste = db.promotions;
    if (idFiliere) liste = liste.filter((p) => p.id_filiere === Number(idFiliere));
    return reussir(liste);
  }),

  http.get(`${BASE}/modules`, async ({ request }) => {
    await attente(180);
    const auth = exigerAuth(request);
    if (!(auth && auth.id)) return auth;
    const url = new URL(request.url);
    const idFiliere = url.searchParams.get('id_filiere');
    let liste = db.modules;
    if (idFiliere) liste = liste.filter((m) => m.id_filiere === Number(idFiliere));
    return reussir(liste);
  }),

  http.get(`${BASE}/referentiels`, async ({ request }) => {
    await attente(200);
    const auth = exigerAuth(request);
    if (!(auth && auth.id)) return auth;
    return reussir({
      types_documents: db.types_documents,
      extensions: db.extensions,
      regles_type_extension: db.regles_type_extension,
      annees_academiques: db.annees_academiques,
    });
  }),
];
