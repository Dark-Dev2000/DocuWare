// Parcours critiques (React Testing Library, exigence §10) :
//  - connexion réussie → redirection selon rôle ;
//  - inscription avec vérification à 6 chiffres ;
//  - dépôt avec erreur d'extension ;
//  - bannette : valider puis rejeter avec motif ;
//  - gardes de routes (étudiant bloqué sur /admin), 404.
import { describe, it, expect } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Routes, Route } from 'react-router-dom';
import Connexion from '../pages/Connexion';
import Inscription from '../pages/Inscription';
import Verification from '../pages/Verification';
import Depot from '../pages/Depot';
import Bannette from '../pages/Bannette';
import Introuvable from '../pages/Introuvable';
import Accueil from '../pages/Accueil';
import { GarderRole } from '../routes/gardes';
import { renderAvecFournisseurs, seConnecter } from './utiles';

const PARCOURS = (
  <Routes>
    <Route path="/connexion" element={<Connexion />} />
    <Route path="/accueil" element={<div>TABLEAU-DE-BORD</div>} />
    <Route path="/inscription" element={<Inscription />} />
    <Route path="/verification" element={<Verification />} />
    <Route path="/depot" element={<Depot />} />
    <Route path="/validation" element={<Bannette />} />
    <Route path="/admin" element={<GarderRole roles={['MODERATEUR', 'ADMINISTRATEUR']}><div>ADMIN</div></GarderRole>} />
    <Route path="/permission-refusee" element={<div>PERMISSION-REFUSEE</div>} />
    <Route path="*" element={<Introuvable />} />
  </Routes>
);

describe('Parcours connexion', () => {
  it('connecte un étudiant et redirige vers l\'accueil', async () => {
    const utilisateur = userEvent.setup();
    renderAvecFournisseurs(PARCOURS, { route: '/connexion' });

    await utilisateur.type(screen.getByLabelText(/Email ou matricule/i), '24G00333');
    await utilisateur.type(screen.getByLabelText(/^Mot de passe/i), 'DocuWare2026!');
    await utilisateur.click(screen.getByRole('button', { name: /Connexion/i }));

    await waitFor(() => expect(screen.getByText('TABLEAU-DE-BORD')).toBeInTheDocument(), { timeout: 6000 });
  });

  it('affiche le message neutre du contrat sur des identifiants invalides', async () => {
    const utilisateur = userEvent.setup();
    renderAvecFournisseurs(PARCOURS, { route: '/connexion' });

    await utilisateur.type(screen.getByLabelText(/Email ou matricule/i), '24G00333');
    await utilisateur.type(screen.getByLabelText(/^Mot de passe/i), 'MauvaisMotDePasse1!');
    await utilisateur.click(screen.getByRole('button', { name: /Connexion/i }));

    await waitFor(() =>
      expect(screen.getByText('Identifiant ou mot de passe incorrect.')).toBeInTheDocument(),
      { timeout: 6000 }
    );
  });
});

describe('Parcours inscription + vérification email', () => {
  it('crée le compte, affiche le code de démonstration, vérifie puis active', async () => {
    const utilisateur = userEvent.setup();
    const email = `parcours.${Date.now()}@univ-douala.cm`;
    renderAvecFournisseurs(PARCOURS, { route: '/inscription' });

    await utilisateur.type(screen.getByLabelText(/Email institutionnel/i), email);
    await utilisateur.type(screen.getByLabelText(/^Matricule/i), '25G00456');
    await utilisateur.type(screen.getByLabelText(/^Nom/i), 'NGASSA');
    await utilisateur.type(screen.getByLabelText(/^Prénom/i), 'DANIEL');

    // cascade : département → filière → promotion (référentiels publics A1)
    const selects = screen.getAllByRole('combobox');
    await waitFor(() => expect(selects[0].options.length).toBeGreaterThan(1), { timeout: 6000 });
    await utilisateur.selectOptions(selects[0], '1'); // département
    await waitFor(() => expect(selects[1].options.length).toBeGreaterThan(1), { timeout: 4000 });
    await utilisateur.selectOptions(selects[1], '3'); // filière
    await waitFor(() => expect(selects[2].options.length).toBeGreaterThan(1), { timeout: 4000 });
    await utilisateur.selectOptions(selects[2], '7'); // promotion

    await utilisateur.type(screen.getByLabelText(/^Mot de passe/i), 'MotDePasseFort1!');
    await utilisateur.type(screen.getByLabelText(/Confirmation/i), 'MotDePasseFort1!');
    await utilisateur.click(screen.getByRole('button', { name: /Créer mon compte/i }));

    // Écran de vérification avec code de démonstration affiché
    await waitFor(() => expect(screen.getByText(/Mode démonstration/i)).toBeInTheDocument(), { timeout: 8000 });
    const bandeau = screen.getByText(/votre code de vérification est/i).closest('div');
    const code = bandeau.textContent.match(/\d{6}/)?.[0];
    expect(code).toMatch(/^\d{6}$/);

    await utilisateur.type(screen.getByLabelText(/Code de vérification/i), code);
    await utilisateur.click(screen.getByRole('button', { name: /Vérifier mon adresse/i }));

    await waitFor(() =>
      expect(screen.getByText(/Votre compte est actif/i)).toBeInTheDocument(),
      { timeout: 6000 }
    );
  });
});

describe('Parcours dépôt', () => {
  it('refuse une extension non autorisée avant l\'envoi (§2.6)', async () => {
    await seConnecter();
    const utilisateur = userEvent.setup();
    const { container } = renderAvecFournisseurs(PARCOURS, { route: '/depot' });

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Indexation' })).toBeInTheDocument(), { timeout: 6000 });

    // Choisir le type COURS (extensions pdf/docx/doc/pptx)
    const selectType = container.querySelector('#type-select');
    await waitFor(() => expect(selectType.options.length).toBeGreaterThan(1), { timeout: 6000 });
    await utilisateur.selectOptions(selectType, '1');

    // Uploader un fichier .exe → refusé côté client
    const fichierRefuse = new File(['contenu'], 'virus.exe', { type: 'application/octet-stream' });
    const champFichier = container.querySelector('input[type="file"]');
    await utilisateur.upload(champFichier, fichierRefuse);

    await waitFor(() =>
      expect(screen.getByText(/Extension « \.exe » refusée/i)).toBeInTheDocument(),
      { timeout: 4000 }
    );
  });

  it('accepte un PDF valide et affiche le récapitulatif du fichier', async () => {
    await seConnecter();
    const utilisateur = userEvent.setup();
    const { container } = renderAvecFournisseurs(PARCOURS, { route: '/depot' });

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Indexation' })).toBeInTheDocument(), { timeout: 6000 });
    const selectType = container.querySelector('#type-select');
    await waitFor(() => expect(selectType.options.length).toBeGreaterThan(1), { timeout: 6000 });
    await utilisateur.selectOptions(selectType, '1');

    const fichierOk = new File(['%PDF-1.4'], 'td-bd-ch2.pdf', { type: 'application/pdf' });
    await utilisateur.upload(container.querySelector('input[type="file"]'), fichierOk);

    expect(await screen.findByText('td-bd-ch2.pdf')).toBeInTheDocument();
  });
});

describe('Parcours bannette (modérateur)', () => {
  it('valide une version en attente après confirmation', async () => {
    await seConnecter('0977231');
    const utilisateur = userEvent.setup();
    renderAvecFournisseurs(PARCOURS, { route: '/validation' });

    await waitFor(() => expect(screen.getAllByRole('button').length).toBeGreaterThan(2), { timeout: 6000 });
    const premierElement = screen.getAllByRole('button', { name: /v1|v2/ })[0];
    await utilisateur.click(premierElement);

    const boutonValider = await screen.findByRole('button', { name: /Valider$/i }, { timeout: 4000 });
    await utilisateur.click(boutonValider);

    const boutonConfirmer = await screen.findByRole('button', { name: /^Confirmer$/i }, { timeout: 4000 });
    await utilisateur.click(boutonConfirmer);

    await waitFor(() =>
      expect(screen.getByText('Document validé')).toBeInTheDocument(),
      { timeout: 6000 }
    );
  });

  it('rejette une version avec un motif obligatoire conseillé', async () => {
    await seConnecter('0977231');
    const utilisateur = userEvent.setup();
    renderAvecFournisseurs(PARCOURS, { route: '/validation' });

    await waitFor(() => expect(screen.getAllByRole('button').length).toBeGreaterThan(2), { timeout: 6000 });
    const elements = screen.getAllByRole('button', { name: /v1|v2/ });
    await utilisateur.click(elements[0]);

    const champMotif = await screen.findByPlaceholderText(/Motif \(recommandé/i, {}, { timeout: 4000 });
    await utilisateur.type(champMotif, 'Scan illisible : recadrer les pages.');
    await utilisateur.click(screen.getByRole('button', { name: /Rejeter/i }));

    const boutonConfirmer = await screen.findByRole('button', { name: /^Confirmer$/i }, { timeout: 4000 });
    await utilisateur.click(boutonConfirmer);

    await waitFor(() =>
      expect(screen.getByText('Document rejeté')).toBeInTheDocument(),
      { timeout: 6000 }
    );
  });
});

describe('Gardes de routes et écrans système', () => {
  it('bloque un étudiant sur /admin et renvoie vers 403', async () => {
    await seConnecter('24G00333');
    renderAvecFournisseurs(PARCOURS, { route: '/admin' });
    await waitFor(() => expect(screen.getByText('PERMISSION-REFUSEE')).toBeInTheDocument(), { timeout: 6000 });
  });

  it('affiche l\'écran 404 pour une route inconnue', () => {
    renderAvecFournisseurs(PARCOURS, { route: '/route-inexistante' });
    expect(screen.getByText('Page introuvable')).toBeInTheDocument();
  });
});

describe('Accueil connecté', () => {
  it('affiche la salutation et les actions rapides pour un étudiant connecté', async () => {
    await seConnecter('24G00333');
    renderAvecFournisseurs(
      <Routes><Route path="/accueil" element={<Accueil />} /></Routes>,
      { route: '/accueil' }
    );
    await waitFor(() => expect(screen.getByText(/Bonjour MEBAEL/i)).toBeInTheDocument(), { timeout: 6000 });
    expect(screen.getByText(/Explorer la bibliothèque/i)).toBeInTheDocument();
    expect(screen.getByText(/Déposer un document/i)).toBeInTheDocument();
  });
});
