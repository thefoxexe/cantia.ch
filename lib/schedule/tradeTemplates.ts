// Planning de chantier — built-in templates, one per building trade.
// A company sees first the templates of the trades it ticked at sign-up
// (organizations.trade_specialties, lib/trades.ts), the others below.
// Indicative durations in working days, finish-to-start links, milestones
// (duration 0) for the usual checkpoints (essai de pression, RaSi, réception…).
// Pure data and functions (no React Native) so Node can test them.
import type { ItemKind } from './calc.ts';
import { villaTemplate, type TemplateData } from './templates.ts';

type L = [fr: string, de: string, it: string];
type Task = [key: string, name: L, trade: keyof typeof TRADES, days: number, after?: string[]];
interface Tpl {
  key: string;
  title: L;
  specialties: string[];
  phases: { name: L; tasks: Task[] }[];
}

const TRADES = {
  elec: ['Électricité', 'Elektro', 'Elettricità'],
  pv: ['Photovoltaïque', 'Photovoltaik', 'Fotovoltaico'],
  san: ['Sanitaire', 'Sanitär', 'Sanitari'],
  chauf: ['Chauffage', 'Heizung', 'Riscaldamento'],
  vent: ['Ventilation', 'Lüftung', 'Ventilazione'],
  menu: ['Menuiserie', 'Schreinerei', 'Falegnameria'],
  charp: ['Charpente', 'Zimmerarbeiten', 'Carpenteria'],
  ferb: ['Ferblanterie / couverture', 'Spenglerei / Bedachung', 'Lattoneria / copertura'],
  scaf: ['Échafaudage', 'Gerüstbau', 'Ponteggi'],
  fac: ['Façade', 'Fassade', 'Facciata'],
  iso: ['Isolation', 'Dämmung', 'Isolazione'],
  peint: ['Peinture', 'Malerarbeiten', 'Pittura'],
  plat: ['Plâtrerie', 'Gipserarbeiten', 'Gessatura'],
  carr: ['Carrelage', 'Plattenarbeiten', 'Piastrelle'],
  chape: ['Chape', 'Unterlagsboden', 'Massetto'],
  sols: ['Revêtements de sols', 'Bodenbeläge', 'Pavimenti'],
  mac: ['Maçonnerie / béton', 'Maurerarbeiten / Beton', 'Opere murarie / calcestruzzo'],
  terr: ['Terrassement', 'Erdarbeiten', 'Scavi'],
  inst: ['Installation de chantier', 'Baustelleninstallation', 'Installazione di cantiere'],
  geom: ['Géomètre', 'Geometer', 'Geometra'],
  gc: ['Génie civil', 'Tiefbau', 'Genio civile'],
  demo: ['Démolition', 'Rückbau', 'Demolizione'],
  serr: ['Serrurerie', 'Metallbau', 'Carpenteria metallica'],
  vit: ['Vitrerie', 'Glaserei', 'Vetreria'],
  paysa: ['Aménagements extérieurs', 'Umgebungsarbeiten', 'Sistemazioni esterne'],
  pisc: ['Piscine', 'Schwimmbad', 'Piscina'],
  arch: ['Architecte', 'Architektur', 'Architettura'],
  recep: ['Réception', 'Abnahme', 'Collaudo'],
} satisfies Record<string, L>;

const RECEPTION: L = ['Réception', 'Abnahme', 'Collaudo'];
const END: L = ['Fin de chantier', 'Bauende', 'Fine cantiere'];
const PREP: L = ['Préparation', 'Vorbereitung', 'Preparazione'];

const TPLS: Tpl[] = [
  {
    key: 'electricite',
    title: ['Installation électrique', 'Elektroinstallation', 'Impianto elettrico'],
    specialties: ['electricite', 'domotique'],
    phases: [
      { name: PREP, tasks: [
        ['e1', ['Relevés, plans et commande du matériel', 'Aufnahmen, Pläne und Materialbestellung', 'Rilievi, piani e ordine del materiale'], 'elec', 3],
        ['e2', ['Installation de chantier (tableau provisoire)', 'Bauprovisorium (provisorischer Verteiler)', 'Installazione di cantiere (quadro provvisorio)'], 'elec', 1, ['e1']],
      ] },
      { name: ['Gros œuvre', 'Rohbau', 'Rustico'], tasks: [
        ['e3', ['Tubes et boîtes dans les dalles', 'Rohre und Dosen in den Decken', 'Tubi e scatole nelle solette'], 'elec', 5, ['e2']],
        ['e4', ['Saignées et tubages des murs', 'Schlitze und Rohre in den Wänden', 'Tracce e tubi nei muri'], 'elec', 5, ['e3']],
      ] },
      { name: ['Second œuvre', 'Ausbau', 'Finiture interne'], tasks: [
        ['e5', ['Tirage des câbles', 'Kabel einziehen', 'Posa dei cavi'], 'elec', 5, ['e4']],
        ['e6', ['Pose du tableau électrique', 'Montage der Hauptverteilung', 'Posa del quadro elettrico'], 'elec', 2, ['e5']],
        ['e7', ['Appareillage (prises, interrupteurs, luminaires)', 'Apparate (Steckdosen, Schalter, Leuchten)', 'Apparecchi (prese, interruttori, lampade)'], 'elec', 4, ['e6']],
        ['e8', ['Raccordements techniques (chauffage, ventilation, cuisine)', 'Technische Anschlüsse (Heizung, Lüftung, Küche)', 'Allacciamenti tecnici (riscaldamento, ventilazione, cucina)'], 'elec', 2, ['e7']],
      ] },
      { name: ['Mise en service', 'Inbetriebnahme', 'Messa in servizio'], tasks: [
        ['e9', ['Mesures et contrôle final', 'Messungen und Schlusskontrolle', 'Misure e controllo finale'], 'elec', 1, ['e8']],
        ['e10', ['Rapport de sécurité (RaSi) remis', 'Sicherheitsnachweis (SiNa) abgegeben', 'Rapporto di sicurezza (RaSi) consegnato'], 'elec', 0, ['e9']],
        ['e11', RECEPTION, 'recep', 0, ['e10']],
      ] },
    ],
  },
  {
    key: 'photovoltaique',
    title: ['Installation photovoltaïque', 'Photovoltaikanlage', 'Impianto fotovoltaico'],
    specialties: ['electricite'],
    phases: [
      { name: ['Étude', 'Planung', 'Studio'], tasks: [
        ['p1', ['Visite et relevé de la toiture', 'Besichtigung und Dachaufnahme', 'Sopralluogo e rilievo del tetto'], 'pv', 1],
        ['p2', ['Dimensionnement et offre', 'Auslegung und Offerte', 'Dimensionamento e offerta'], 'pv', 3, ['p1']],
        ['p3', ['Annonces (gestionnaire de réseau, commune)', 'Meldungen (Netzbetreiber, Gemeinde)', 'Notifiche (gestore di rete, comune)'], 'pv', 10, ['p2']],
        ['p4', ['Commande du matériel', 'Materialbestellung', 'Ordine del materiale'], 'pv', 10, ['p2']],
      ] },
      { name: ['Pose', 'Montage', 'Posa'], tasks: [
        ['p5', ['Échafaudage et sécurité en toiture', 'Gerüst und Absturzsicherung', 'Ponteggio e sicurezza sul tetto'], 'scaf', 1, ['p3', 'p4']],
        ['p6', ['Fixations et panneaux', 'Unterkonstruktion und Module', 'Fissaggi e pannelli'], 'pv', 3, ['p5']],
        ['p7', ['Câblage DC et onduleur', 'DC-Verkabelung und Wechselrichter', 'Cablaggio DC e inverter'], 'elec', 2, ['p6']],
        ['p8', ['Raccordement AC et compteur', 'AC-Anschluss und Zähler', 'Allacciamento AC e contatore'], 'elec', 1, ['p7']],
      ] },
      { name: ['Mise en service', 'Inbetriebnahme', 'Messa in servizio'], tasks: [
        ['p9', ['Mise en service et contrôle', 'Inbetriebnahme und Kontrolle', 'Messa in servizio e controllo'], 'pv', 1, ['p8']],
        ['p10', ['Démontage de l’échafaudage', 'Gerüstabbau', 'Smontaggio del ponteggio'], 'scaf', 1, ['p9']],
        ['p11', ['Rapport de sécurité et annonce Pronovo', 'Sicherheitsnachweis und Pronovo-Anmeldung', 'Rapporto di sicurezza e notifica Pronovo'], 'pv', 2, ['p9']],
        ['p12', ['Remise au client', 'Übergabe an den Kunden', 'Consegna al cliente'], 'recep', 0, ['p10', 'p11']],
      ] },
    ],
  },
  {
    key: 'sanitaire',
    title: ['Installation sanitaire', 'Sanitärinstallation', 'Impianto sanitario'],
    specialties: ['sanitaire'],
    phases: [
      { name: PREP, tasks: [['s1', ['Relevés, plans et commande', 'Aufnahmen, Pläne und Bestellung', 'Rilievi, piani e ordine'], 'san', 3]] },
      { name: ['Gros œuvre', 'Rohbau', 'Rustico'], tasks: [
        ['s2', ['Écoulements sous dalle', 'Grundleitungen', 'Scarichi sotto platea'], 'san', 3, ['s1']],
        ['s3', ['Réservations et pièces à sceller', 'Aussparungen und Einlegeteile', 'Riservazioni e pezzi da murare'], 'san', 3, ['s2']],
      ] },
      { name: ['Installations', 'Installationen', 'Installazioni'], tasks: [
        ['s4', ['Bâtis-supports', 'Montageelemente', 'Telai di supporto'], 'san', 3, ['s3']],
        ['s5', ['Conduites d’eau froide et chaude', 'Kalt- und Warmwasserleitungen', 'Condotte acqua fredda e calda'], 'san', 5, ['s4']],
        ['s6', ['Essai de pression', 'Druckprobe', 'Prova di pressione'], 'san', 0, ['s5']],
      ] },
      { name: ['Finitions', 'Fertigstellung', 'Finiture'], tasks: [
        ['s7', ['Pose des appareils sanitaires (après carrelage)', 'Apparatemontage (nach Plattenarbeiten)', 'Posa degli apparecchi sanitari (dopo le piastrelle)'], 'san', 4, ['s6']],
        ['s8', ['Robinetterie et raccordements', 'Armaturen und Anschlüsse', 'Rubinetteria e allacciamenti'], 'san', 2, ['s7']],
        ['s9', ['Rinçage et mise en service', 'Spülung und Inbetriebnahme', 'Risciacquo e messa in servizio'], 'san', 1, ['s8']],
        ['s10', RECEPTION, 'recep', 0, ['s9']],
      ] },
    ],
  },
  {
    key: 'chauffage',
    title: ['Chauffage (pompe à chaleur)', 'Heizung (Wärmepumpe)', 'Riscaldamento (pompa di calore)'],
    specialties: ['chauffage'],
    phases: [
      { name: ['Étude', 'Planung', 'Studio'], tasks: [
        ['c1', ['Calcul des besoins et dimensionnement', 'Wärmebedarf und Auslegung', 'Calcolo del fabbisogno e dimensionamento'], 'chauf', 3],
        ['c2', ['Autorisation (forage ou PAC extérieure)', 'Bewilligung (Bohrung oder Aussengerät)', 'Autorizzazione (perforazione o PDC esterna)'], 'chauf', 15, ['c1']],
        ['c3', ['Commande du matériel', 'Materialbestellung', 'Ordine del materiale'], 'chauf', 15, ['c1']],
      ] },
      { name: ['Installation', 'Installation', 'Installazione'], tasks: [
        ['c4', ['Sondes géothermiques ou unité extérieure', 'Erdsonden oder Aussengerät', 'Sonde geotermiche o unità esterna'], 'chauf', 5, ['c2', 'c3']],
        ['c5', ['Distribution (conduites, collecteurs)', 'Verteilung (Leitungen, Verteiler)', 'Distribuzione (condotte, collettori)'], 'chauf', 5, ['c4']],
        ['c6', ['Chauffage au sol ou radiateurs', 'Bodenheizung oder Heizkörper', 'Riscaldamento a pavimento o radiatori'], 'chauf', 5, ['c5']],
        ['c7', ['Essai de pression', 'Druckprobe', 'Prova di pressione'], 'chauf', 0, ['c6']],
        ['c8', ['Chaufferie (PAC, boiler, accumulateur)', 'Heizraum (WP, Boiler, Speicher)', 'Locale caldaia (PDC, boiler, accumulatore)'], 'chauf', 3, ['c7']],
        ['c9', ['Raccordement électrique', 'Elektroanschluss', 'Allacciamento elettrico'], 'elec', 1, ['c8']],
      ] },
      { name: ['Mise en service', 'Inbetriebnahme', 'Messa in servizio'], tasks: [
        ['c10', ['Remplissage, réglage et mise en service', 'Füllen, Einstellen und Inbetriebnahme', 'Riempimento, regolazione e messa in servizio'], 'chauf', 2, ['c9']],
        ['c11', ['Équilibrage hydraulique', 'Hydraulischer Abgleich', 'Bilanciamento idraulico'], 'chauf', 1, ['c10']],
        ['c12', ['Instruction du client et réception', 'Instruktion und Abnahme', 'Istruzione del cliente e collaudo'], 'recep', 0, ['c11']],
      ] },
    ],
  },
  {
    key: 'ventilation',
    title: ['Installation de ventilation', 'Lüftungsanlage', 'Impianto di ventilazione'],
    specialties: ['ventilation'],
    phases: [
      { name: PREP, tasks: [
        ['v1', ['Relevés, plans et calculs', 'Aufnahmen, Pläne und Berechnungen', 'Rilievi, piani e calcoli'], 'vent', 3],
        ['v2', ['Commande du matériel', 'Materialbestellung', 'Ordine del materiale'], 'vent', 10, ['v1']],
        ['v3', ['Réservations et gaines en dalle', 'Aussparungen und Rohre in der Decke', 'Riservazioni e canali in soletta'], 'vent', 3, ['v1']],
      ] },
      { name: ['Installation', 'Installation', 'Installazione'], tasks: [
        ['v4', ['Appareil de ventilation (monobloc)', 'Lüftungsgerät (Monoblock)', 'Apparecchio di ventilazione (monoblocco)'], 'vent', 2, ['v2', 'v3']],
        ['v5', ['Réseau de gaines', 'Kanalnetz', 'Rete di canali'], 'vent', 5, ['v4']],
        ['v6', ['Isolation des gaines', 'Kanalisolation', 'Isolazione dei canali'], 'vent', 2, ['v5']],
        ['v7', ['Bouches et grilles (après plâtrerie)', 'Ventile und Gitter (nach Gipserarbeiten)', 'Bocchette e griglie (dopo la gessatura)'], 'vent', 2, ['v6']],
        ['v8', ['Raccordement électrique et régulation', 'Elektroanschluss und Regulierung', 'Allacciamento elettrico e regolazione'], 'elec', 1, ['v7']],
      ] },
      { name: ['Mise en service', 'Inbetriebnahme', 'Messa in servizio'], tasks: [
        ['v9', ['Mesure des débits et réglage', 'Volumenstrommessung und Einregulierung', 'Misura delle portate e regolazione'], 'vent', 1, ['v8']],
        ['v10', RECEPTION, 'recep', 0, ['v9']],
      ] },
    ],
  },
  {
    key: 'menuiserie',
    title: ['Menuiserie et agencement', 'Schreinerei und Innenausbau', 'Falegnameria e arredamento'],
    specialties: ['menuiserie', 'agencement'],
    phases: [
      { name: ['Étude', 'Planung', 'Studio'], tasks: [
        ['m1', ['Prise de mesures sur place', 'Massaufnahme vor Ort', 'Misure sul posto'], 'menu', 1],
        ['m2', ['Plans d’exécution', 'Werkpläne', 'Piani esecutivi'], 'menu', 3, ['m1']],
        ['m3', ['Plans validés par le client', 'Pläne vom Kunden freigegeben', 'Piani approvati dal cliente'], 'menu', 0, ['m2']],
      ] },
      { name: ['Atelier', 'Werkstatt', 'Officina'], tasks: [
        ['m4', ['Commande des matériaux', 'Materialbestellung', 'Ordine dei materiali'], 'menu', 5, ['m3']],
        ['m5', ['Fabrication en atelier', 'Fertigung in der Werkstatt', 'Fabbricazione in officina'], 'menu', 10, ['m4']],
        ['m6', ['Finition (vernis, laque)', 'Oberfläche (Lack, Lasur)', 'Finitura (vernice, lacca)'], 'menu', 3, ['m5']],
      ] },
      { name: ['Pose', 'Montage', 'Posa'], tasks: [
        ['m7', ['Livraison et pose', 'Lieferung und Montage', 'Consegna e posa'], 'menu', 3, ['m6']],
        ['m8', ['Quincaillerie et réglages', 'Beschläge und Einstellungen', 'Ferramenta e regolazioni'], 'menu', 1, ['m7']],
        ['m9', RECEPTION, 'recep', 0, ['m8']],
      ] },
    ],
  },
  {
    key: 'charpente',
    title: ['Charpente', 'Zimmerarbeiten', 'Carpenteria'],
    specialties: ['charpente'],
    phases: [
      { name: PREP, tasks: [
        ['h1', ['Relevés et plans', 'Aufnahmen und Pläne', 'Rilievi e piani'], 'charp', 3],
        ['h2', ['Commande du bois', 'Holzbestellung', 'Ordine del legname'], 'charp', 5, ['h1']],
        ['h3', ['Taille en atelier', 'Abbund in der Werkstatt', 'Lavorazione in officina'], 'charp', 5, ['h2']],
        ['h4', ['Échafaudage', 'Gerüst', 'Ponteggio'], 'scaf', 1, ['h1']],
      ] },
      { name: ['Montage', 'Montage', 'Montaggio'], tasks: [
        ['h5', ['Levage et montage', 'Aufrichte und Montage', 'Sollevamento e montaggio'], 'charp', 3, ['h3', 'h4']],
        ['h6', ['Sous-couverture', 'Unterdach', 'Sottotetto'], 'charp', 2, ['h5']],
        ['h7', ['Mise hors d’eau', 'Wasserdicht', 'Messa all’asciutto'], 'charp', 0, ['h6']],
        ['h8', ['Couverture et ferblanterie', 'Bedachung und Spenglerei', 'Copertura e lattoneria'], 'ferb', 5, ['h7']],
      ] },
      { name: END, tasks: [['h9', RECEPTION, 'recep', 0, ['h8']]] },
    ],
  },
  {
    key: 'ferblanterie',
    title: ['Ferblanterie et couverture', 'Spenglerei und Bedachung', 'Lattoneria e copertura'],
    specialties: ['ferblanterie'],
    phases: [
      { name: PREP, tasks: [
        ['f1', ['Relevés', 'Aufnahmen', 'Rilievi'], 'ferb', 1],
        ['f2', ['Commande du matériel', 'Materialbestellung', 'Ordine del materiale'], 'ferb', 5, ['f1']],
        ['f3', ['Échafaudage', 'Gerüst', 'Ponteggio'], 'scaf', 1, ['f1']],
      ] },
      { name: ['Toiture', 'Dach', 'Tetto'], tasks: [
        ['f4', ['Dépose de l’ancienne couverture', 'Abbruch der alten Bedachung', 'Rimozione della vecchia copertura'], 'ferb', 2, ['f2', 'f3']],
        ['f5', ['Lattage et sous-couverture', 'Lattung und Unterdach', 'Listellatura e sottotetto'], 'ferb', 2, ['f4']],
        ['f6', ['Couverture', 'Bedachung', 'Copertura'], 'ferb', 5, ['f5']],
        ['f7', ['Ferblanterie (chéneaux, descentes, raccords)', 'Spenglerarbeiten (Rinnen, Ablaufrohre, Anschlüsse)', 'Lattoneria (canali, pluviali, raccordi)'], 'ferb', 3, ['f6']],
        ['f8', ['Contrôle d’étanchéité', 'Dichtheitskontrolle', 'Controllo dell’impermeabilità'], 'ferb', 0, ['f7']],
      ] },
      { name: END, tasks: [
        ['f9', ['Démontage de l’échafaudage', 'Gerüstabbau', 'Smontaggio del ponteggio'], 'scaf', 1, ['f8']],
        ['f10', RECEPTION, 'recep', 0, ['f9']],
      ] },
    ],
  },
  {
    key: 'facade',
    title: ['Façade et isolation périphérique', 'Fassade und Aussendämmung', 'Facciata e isolamento a cappotto'],
    specialties: ['facades', 'isolation'],
    phases: [
      { name: PREP, tasks: [
        ['a1', ['Échafaudage', 'Gerüst', 'Ponteggio'], 'scaf', 2],
        ['a2', ['Préparation du support', 'Untergrundvorbereitung', 'Preparazione del supporto'], 'fac', 2, ['a1']],
      ] },
      { name: ['Façade', 'Fassade', 'Facciata'], tasks: [
        ['a3', ['Pose de l’isolation', 'Dämmung montieren', 'Posa dell’isolamento'], 'iso', 5, ['a2']],
        ['a4', ['Treillis et sous-enduit', 'Armierung und Grundputz', 'Rete e intonaco di fondo'], 'fac', 3, ['a3']],
        ['a5', ['Séchage', 'Trocknung', 'Asciugatura'], 'fac', 5, ['a4']],
        ['a6', ['Enduit de finition', 'Deckputz', 'Intonaco di finitura'], 'fac', 3, ['a5']],
        ['a7', ['Peinture de façade', 'Fassadenanstrich', 'Pittura della facciata'], 'peint', 3, ['a6']],
        ['a8', ['Raccords et finitions', 'Anschlüsse und Abschlussarbeiten', 'Raccordi e finiture'], 'fac', 1, ['a7']],
      ] },
      { name: END, tasks: [
        ['a9', ['Démontage de l’échafaudage', 'Gerüstabbau', 'Smontaggio del ponteggio'], 'scaf', 1, ['a8']],
        ['a10', RECEPTION, 'recep', 0, ['a9']],
      ] },
    ],
  },
  {
    key: 'platrerie',
    title: ['Plâtrerie et peinture', 'Gipser- und Malerarbeiten', 'Gessatura e pittura'],
    specialties: ['platreriePeinture'],
    phases: [
      { name: ['Plâtrerie', 'Gipserarbeiten', 'Gessatura'], tasks: [
        ['g1', ['Protection des sols et des lieux', 'Abdecken von Böden und Räumen', 'Protezione dei pavimenti e dei locali'], 'peint', 1],
        ['g2', ['Cloisons et doublages', 'Trennwände und Vorsatzschalen', 'Pareti divisorie e contropareti'], 'plat', 5, ['g1']],
        ['g3', ['Plafonds', 'Decken', 'Soffitti'], 'plat', 3, ['g2']],
        ['g4', ['Bandes et lissage', 'Spachteln und Glätten', 'Stuccatura e lisciatura'], 'plat', 4, ['g3']],
        ['g5', ['Séchage', 'Trocknung', 'Asciugatura'], 'plat', 3, ['g4']],
      ] },
      { name: ['Peinture', 'Malerarbeiten', 'Pittura'], tasks: [
        ['g6', ['Ponçage et préparation', 'Schleifen und Vorbereitung', 'Levigatura e preparazione'], 'peint', 2, ['g5']],
        ['g7', ['Couche de fond', 'Grundierung', 'Mano di fondo'], 'peint', 2, ['g6']],
        ['g8', ['Couches de finition', 'Deckanstriche', 'Mani di finitura'], 'peint', 3, ['g7']],
        ['g9', ['Retouches et nettoyage', 'Ausbesserungen und Reinigung', 'Ritocchi e pulizia'], 'peint', 1, ['g8']],
        ['g10', RECEPTION, 'recep', 0, ['g9']],
      ] },
    ],
  },
  {
    key: 'carrelage',
    title: ['Carrelage et revêtements de sols', 'Platten- und Bodenbeläge', 'Piastrelle e pavimenti'],
    specialties: ['carrelage', 'sols'],
    phases: [
      { name: PREP, tasks: [
        ['k1', ['Contrôle du support (humidité de la chape)', 'Untergrundprüfung (Feuchte des Unterlagsbodens)', 'Controllo del supporto (umidità del massetto)'], 'carr', 1],
        ['k2', ['Étanchéité des zones humides', 'Abdichtung der Nassbereiche', 'Impermeabilizzazione delle zone umide'], 'carr', 2, ['k1']],
      ] },
      { name: ['Pose', 'Verlegung', 'Posa'], tasks: [
        ['k3', ['Pose des sols', 'Bodenbeläge verlegen', 'Posa dei pavimenti'], 'carr', 5, ['k2']],
        ['k4', ['Faïence murale', 'Wandplatten', 'Rivestimenti murali'], 'carr', 4, ['k3']],
        ['k5', ['Joints', 'Fugen', 'Fughe'], 'carr', 2, ['k4']],
        ['k6', ['Plinthes et silicone', 'Sockel und Silikon', 'Zoccolini e silicone'], 'carr', 1, ['k5']],
      ] },
      { name: END, tasks: [
        ['k7', ['Nettoyage final', 'Schlussreinigung', 'Pulizia finale'], 'carr', 1, ['k6']],
        ['k8', RECEPTION, 'recep', 0, ['k7']],
      ] },
    ],
  },
  {
    key: 'chape',
    title: ['Chape', 'Unterlagsboden', 'Massetto'],
    specialties: ['chape'],
    phases: [
      { name: ['Chape', 'Unterlagsboden', 'Massetto'], tasks: [
        ['q1', ['Isolation phonique et thermique', 'Tritt- und Wärmedämmung', 'Isolazione acustica e termica'], 'chape', 1],
        ['q2', ['Bandes de rive et film', 'Randdämmstreifen und Folie', 'Strisce perimetrali e film'], 'chape', 1, ['q1']],
        ['q3', ['Coulage de la chape', 'Einbringen des Unterlagsbodens', 'Getto del massetto'], 'chape', 1, ['q2']],
        ['q4', ['Séchage', 'Trocknung', 'Asciugatura'], 'chape', 20, ['q3']],
        ['q5', ['Contrôle d’humidité (mesure CM)', 'Feuchtemessung (CM-Messung)', 'Controllo dell’umidità (misura CM)'], 'chape', 0, ['q4']],
      ] },
    ],
  },
  {
    key: 'grosOeuvre',
    title: ['Gros œuvre (maçonnerie et béton)', 'Rohbau (Maurer- und Betonarbeiten)', 'Rustico (opere murarie e calcestruzzo)'],
    specialties: ['maconnerie', 'betonArme', 'terrassement'],
    phases: [
      { name: PREP, tasks: [
        ['o1', ['Installation de chantier', 'Baustelleninstallation', 'Installazione di cantiere'], 'inst', 2],
        ['o2', ['Implantation', 'Absteckung', 'Tracciamento'], 'geom', 1, ['o1']],
      ] },
      { name: ['Fondations', 'Fundation', 'Fondazioni'], tasks: [
        ['o3', ['Terrassement', 'Aushub', 'Scavo'], 'terr', 5, ['o2']],
        ['o4', ['Béton de propreté', 'Magerbeton', 'Magrone'], 'mac', 1, ['o3']],
        ['o5', ['Coffrage et armature des fondations', 'Schalung und Bewehrung der Fundamente', 'Casseratura e armatura delle fondazioni'], 'mac', 3, ['o4']],
        ['o6', ['Bétonnage des fondations', 'Betonieren der Fundamente', 'Getto delle fondazioni'], 'mac', 1, ['o5']],
      ] },
      { name: ['Élévation', 'Aufbau', 'Elevazione'], tasks: [
        ['o7', ['Murs du sous-sol', 'Wände Untergeschoss', 'Muri del piano interrato'], 'mac', 8, ['o6']],
        ['o8', ['Dalle sur sous-sol', 'Decke über Untergeschoss', 'Soletta sul piano interrato'], 'mac', 5, ['o7']],
        ['o9', ['Remblayage', 'Hinterfüllung', 'Rinterro'], 'terr', 2, ['o8']],
        ['o10', ['Murs du rez-de-chaussée', 'Wände Erdgeschoss', 'Muri del pianterreno'], 'mac', 8, ['o8']],
        ['o11', ['Dalle sur rez-de-chaussée', 'Decke über Erdgeschoss', 'Soletta sul pianterreno'], 'mac', 5, ['o10']],
      ] },
      { name: END, tasks: [
        ['o12', ['Repli de l’installation de chantier', 'Abbau der Baustelleninstallation', 'Smantellamento del cantiere'], 'inst', 1, ['o9', 'o11']],
        ['o13', ['Réception du gros œuvre', 'Abnahme Rohbau', 'Collaudo del rustico'], 'recep', 0, ['o12']],
      ] },
    ],
  },
  {
    key: 'genieCivil',
    title: ['Génie civil (canalisations et routes)', 'Tiefbau (Kanalisation und Strassen)', 'Genio civile (canalizzazioni e strade)'],
    specialties: ['genieCivil', 'terrassement'],
    phases: [
      { name: PREP, tasks: [
        ['r1', ['Installation et signalisation', 'Installation und Signalisation', 'Installazione e segnaletica'], 'inst', 2],
        ['r2', ['Piquetage et sondages', 'Absteckung und Sondierungen', 'Picchettamento e sondaggi'], 'geom', 2, ['r1']],
      ] },
      { name: ['Réseaux', 'Leitungen', 'Reti'], tasks: [
        ['r3', ['Fouilles', 'Grabenaushub', 'Scavi'], 'terr', 5, ['r2']],
        ['r4', ['Canalisations (eaux claires et usées)', 'Kanalisation (Meteor- und Schmutzwasser)', 'Canalizzazioni (acque chiare e luride)'], 'gc', 8, ['r3']],
        ['r5', ['Essai d’étanchéité', 'Dichtheitsprüfung', 'Prova di tenuta'], 'gc', 0, ['r4']],
        ['r6', ['Remblayage et compactage', 'Auffüllen und Verdichten', 'Rinterro e compattazione'], 'terr', 3, ['r5']],
      ] },
      { name: ['Chaussée', 'Strassenbau', 'Pavimentazione'], tasks: [
        ['r7', ['Fondation en grave', 'Kiesfundation', 'Fondazione in misto granulare'], 'gc', 3, ['r6']],
        ['r8', ['Bordures', 'Randabschlüsse', 'Cordoli'], 'gc', 3, ['r7']],
        ['r9', ['Enrobé', 'Belag', 'Asfalto'], 'gc', 2, ['r8']],
        ['r10', ['Marquage et remise en état', 'Markierung und Instandstellung', 'Segnaletica e ripristino'], 'gc', 1, ['r9']],
        ['r11', RECEPTION, 'recep', 0, ['r10']],
      ] },
    ],
  },
  {
    key: 'demolition',
    title: ['Démolition', 'Rückbau', 'Demolizione'],
    specialties: ['demolition'],
    phases: [
      { name: PREP, tasks: [
        ['d1', ['Diagnostic amiante et polluants', 'Schadstoffdiagnose (Asbest)', 'Diagnosi amianto e inquinanti'], 'demo', 3],
        ['d2', ['Autorisations et annonces (Suva)', 'Bewilligungen und Meldungen (Suva)', 'Autorizzazioni e notifiche (Suva)'], 'demo', 10, ['d1']],
        ['d3', ['Installation et protections', 'Installation und Schutzmassnahmen', 'Installazione e protezioni'], 'inst', 2, ['d2']],
      ] },
      { name: ['Démolition', 'Rückbau', 'Demolizione'], tasks: [
        ['d4', ['Désamiantage (si nécessaire)', 'Asbestsanierung (falls nötig)', 'Bonifica dell’amianto (se necessario)'], 'demo', 5, ['d3']],
        ['d5', ['Curage intérieur', 'Innenrückbau', 'Sgombero interno'], 'demo', 5, ['d4']],
        ['d6', ['Démolition', 'Abbruch', 'Demolizione'], 'demo', 5, ['d5']],
        ['d7', ['Tri et évacuation des déchets', 'Triage und Entsorgung', 'Smistamento e smaltimento dei rifiuti'], 'demo', 3, ['d6']],
      ] },
      { name: END, tasks: [
        ['d8', ['Remise en état du terrain', 'Instandstellung des Geländes', 'Ripristino del terreno'], 'terr', 2, ['d7']],
        ['d9', ['Fin des travaux', 'Arbeitsende', 'Fine dei lavori'], 'recep', 0, ['d8']],
      ] },
    ],
  },
  {
    key: 'echafaudage',
    title: ['Échafaudage', 'Gerüstbau', 'Ponteggi'],
    specialties: ['echafaudages'],
    phases: [
      { name: PREP, tasks: [
        ['x1', ['Visite et plan d’échafaudage', 'Besichtigung und Gerüstplan', 'Sopralluogo e piano del ponteggio'], 'scaf', 1],
        ['x2', ['Autorisation (domaine public)', 'Bewilligung (öffentlicher Grund)', 'Autorizzazione (suolo pubblico)'], 'scaf', 10, ['x1']],
      ] },
      { name: ['Échafaudage', 'Gerüst', 'Ponteggio'], tasks: [
        ['x3', ['Montage', 'Montage', 'Montaggio'], 'scaf', 2, ['x2']],
        ['x4', ['Contrôle et remise de l’échafaudage', 'Kontrolle und Übergabe des Gerüsts', 'Controllo e consegna del ponteggio'], 'scaf', 0, ['x3']],
        ['x5', ['Location (travaux des autres corps de métier)', 'Miete (Arbeiten der anderen Gewerke)', 'Noleggio (lavori delle altre imprese)'], 'scaf', 40, ['x4']],
        ['x6', ['Démontage', 'Demontage', 'Smontaggio'], 'scaf', 2, ['x5']],
        ['x7', ['Fin de location', 'Mietende', 'Fine noleggio'], 'recep', 0, ['x6']],
      ] },
    ],
  },
  {
    key: 'serrurerie',
    title: ['Serrurerie et construction métallique', 'Metallbau', 'Carpenteria metallica'],
    specialties: ['serrurerie'],
    phases: [
      { name: ['Étude', 'Planung', 'Studio'], tasks: [
        ['z1', ['Relevés sur place', 'Massaufnahme vor Ort', 'Rilievi sul posto'], 'serr', 1],
        ['z2', ['Plans d’atelier', 'Werkstattpläne', 'Piani d’officina'], 'serr', 3, ['z1']],
        ['z3', ['Plans validés par le client', 'Pläne vom Kunden freigegeben', 'Piani approvati dal cliente'], 'serr', 0, ['z2']],
      ] },
      { name: ['Atelier', 'Werkstatt', 'Officina'], tasks: [
        ['z4', ['Commande de l’acier', 'Stahlbestellung', 'Ordine dell’acciaio'], 'serr', 5, ['z3']],
        ['z5', ['Fabrication', 'Fertigung', 'Fabbricazione'], 'serr', 10, ['z4']],
        ['z6', ['Traitement de surface (galvanisation, thermolaquage)', 'Oberflächenbehandlung (Verzinken, Pulverbeschichten)', 'Trattamento superficiale (zincatura, verniciatura a polvere)'], 'serr', 7, ['z5']],
      ] },
      { name: ['Pose', 'Montage', 'Posa'], tasks: [
        ['z7', ['Pose sur chantier', 'Montage auf der Baustelle', 'Posa in cantiere'], 'serr', 3, ['z6']],
        ['z8', RECEPTION, 'recep', 0, ['z7']],
      ] },
    ],
  },
  {
    key: 'vitrerie',
    title: ['Vitrerie', 'Glaserei', 'Vetreria'],
    specialties: ['vitrerie'],
    phases: [
      { name: ['Vitrerie', 'Glaserei', 'Vetreria'], tasks: [
        ['w1', ['Relevés sur place', 'Massaufnahme vor Ort', 'Rilievi sul posto'], 'vit', 1],
        ['w2', ['Commande des verres', 'Glasbestellung', 'Ordine dei vetri'], 'vit', 10, ['w1']],
        ['w3', ['Dépose des anciens vitrages', 'Ausbau der alten Verglasung', 'Rimozione dei vecchi vetri'], 'vit', 1, ['w2']],
        ['w4', ['Pose des vitrages', 'Verglasung montieren', 'Posa dei vetri'], 'vit', 2, ['w3']],
        ['w5', ['Joints et finitions', 'Fugen und Abschlussarbeiten', 'Giunti e finiture'], 'vit', 1, ['w4']],
        ['w6', RECEPTION, 'recep', 0, ['w5']],
      ] },
    ],
  },
  {
    key: 'exterieurs',
    title: ['Aménagements extérieurs', 'Umgebungsarbeiten', 'Sistemazioni esterne'],
    specialties: ['amenagements', 'jardinage', 'clotures'],
    phases: [
      { name: PREP, tasks: [
        ['u1', ['Implantation', 'Absteckung', 'Tracciamento'], 'paysa', 1],
        ['u2', ['Terrassement et modelage', 'Erdarbeiten und Modellierung', 'Scavi e modellazione'], 'terr', 3, ['u1']],
        ['u3', ['Drainage et arrosage', 'Drainage und Bewässerung', 'Drenaggio e irrigazione'], 'paysa', 2, ['u2']],
      ] },
      { name: ['Ouvrages', 'Bauten', 'Opere'], tasks: [
        ['u4', ['Murets et bordures', 'Mauern und Randabschlüsse', 'Muretti e cordoli'], 'paysa', 4, ['u3']],
        ['u5', ['Dallages et chemins', 'Plattenbeläge und Wege', 'Pavimentazioni e vialetti'], 'paysa', 5, ['u4']],
        ['u6', ['Clôtures et portails', 'Zäune und Tore', 'Recinzioni e cancelli'], 'paysa', 3, ['u4']],
      ] },
      { name: ['Plantations', 'Bepflanzung', 'Piantagioni'], tasks: [
        ['u7', ['Terre végétale', 'Humus', 'Terra vegetale'], 'paysa', 2, ['u5', 'u6']],
        ['u8', ['Plantations et gazon', 'Bepflanzung und Rasen', 'Piantagioni e prato'], 'paysa', 3, ['u7']],
        ['u9', RECEPTION, 'recep', 0, ['u8']],
      ] },
    ],
  },
  {
    key: 'piscine',
    title: ['Piscine', 'Schwimmbad', 'Piscina'],
    specialties: ['piscines'],
    phases: [
      { name: PREP, tasks: [
        ['i1', ['Autorisation de construire', 'Baubewilligung', 'Licenza edilizia'], 'pisc', 20],
        ['i2', ['Implantation', 'Absteckung', 'Tracciamento'], 'pisc', 1, ['i1']],
        ['i3', ['Terrassement', 'Aushub', 'Scavo'], 'terr', 3, ['i2']],
      ] },
      { name: ['Construction', 'Bau', 'Costruzione'], tasks: [
        ['i4', ['Radier et parois', 'Bodenplatte und Wände', 'Platea e pareti'], 'pisc', 8, ['i3']],
        ['i5', ['Technique (filtration, conduites)', 'Technik (Filteranlage, Leitungen)', 'Tecnica (filtrazione, condotte)'], 'pisc', 3, ['i4']],
        ['i6', ['Remblayage', 'Hinterfüllung', 'Rinterro'], 'terr', 2, ['i5']],
        ['i7', ['Revêtement (liner ou carrelage)', 'Auskleidung (Folie oder Platten)', 'Rivestimento (liner o piastrelle)'], 'pisc', 4, ['i6']],
        ['i8', ['Plages', 'Umrandung', 'Bordo piscina'], 'pisc', 4, ['i7']],
      ] },
      { name: ['Mise en service', 'Inbetriebnahme', 'Messa in servizio'], tasks: [
        ['i9', ['Remplissage et mise en service', 'Befüllung und Inbetriebnahme', 'Riempimento e messa in servizio'], 'pisc', 2, ['i8']],
        ['i10', RECEPTION, 'recep', 0, ['i9']],
      ] },
    ],
  },
  {
    key: 'architecte',
    title: ['Mandat d’architecte (phases SIA)', 'Architekturmandat (SIA-Phasen)', 'Mandato d’architettura (fasi SIA)'],
    specialties: ['architecture', 'ingenierie', 'geometre'],
    phases: [
      { name: ['Projet', 'Projektierung', 'Progettazione'], tasks: [
        ['y1', ['Études préliminaires et esquisse', 'Vorstudien und Skizze', 'Studi preliminari e schizzo'], 'arch', 10],
        ['y2', ['Avant-projet', 'Vorprojekt', 'Progetto di massima'], 'arch', 15, ['y1']],
        ['y3', ['Avant-projet validé par le maître d’ouvrage', 'Vorprojekt von der Bauherrschaft freigegeben', 'Progetto di massima approvato dal committente'], 'arch', 0, ['y2']],
        ['y4', ['Projet de l’ouvrage', 'Bauprojekt', 'Progetto definitivo'], 'arch', 20, ['y3']],
      ] },
      { name: ['Autorisation', 'Bewilligung', 'Autorizzazione'], tasks: [
        ['y5', ['Dépôt de la demande d’autorisation', 'Baugesuch eingereicht', 'Domanda di costruzione depositata'], 'arch', 0, ['y4']],
        ['y6', ['Procédure d’autorisation', 'Bewilligungsverfahren', 'Procedura di autorizzazione'], 'arch', 40, ['y5']],
        ['y7', ['Permis de construire délivré', 'Baubewilligung erteilt', 'Licenza edilizia rilasciata'], 'arch', 0, ['y6']],
      ] },
      { name: ['Appel d’offres', 'Ausschreibung', 'Appalto'], tasks: [
        ['y8', ['Appels d’offres', 'Ausschreibungen', 'Bandi di concorso'], 'arch', 20, ['y4']],
        ['y9', ['Comparaison des offres et adjudications', 'Offertvergleich und Vergabe', 'Confronto delle offerte e aggiudicazioni'], 'arch', 10, ['y8']],
        ['y10', ['Plans d’exécution', 'Ausführungspläne', 'Piani esecutivi'], 'arch', 20, ['y9']],
      ] },
      { name: ['Réalisation', 'Realisierung', 'Realizzazione'], tasks: [
        ['y11', ['Début des travaux', 'Baubeginn', 'Inizio dei lavori'], 'arch', 0, ['y7', 'y10']],
        ['y12', ['Direction des travaux', 'Bauleitung', 'Direzione lavori'], 'arch', 120, ['y11']],
        ['y13', ['Réception de l’ouvrage', 'Bauabnahme', 'Collaudo dell’opera'], 'recep', 0, ['y12']],
        ['y14', ['Décompte final', 'Schlussabrechnung', 'Conteggio finale'], 'arch', 15, ['y13']],
      ] },
    ],
  },
  {
    key: 'renovation',
    title: ['Rénovation d’appartement', 'Wohnungsrenovation', 'Ristrutturazione di un appartamento'],
    specialties: ['entrepriseGenerale', 'immobilier'],
    phases: [
      { name: PREP, tasks: [
        ['n1', ['Protections et installation', 'Schutzmassnahmen und Installation', 'Protezioni e installazione'], 'inst', 1],
        ['n2', ['Démolition', 'Rückbau', 'Demolizione'], 'demo', 3, ['n1']],
      ] },
      { name: ['Techniques', 'Haustechnik', 'Impianti'], tasks: [
        ['n3', ['Électricité : tubages', 'Elektro: Rohinstallation', 'Elettricità: tubazioni'], 'elec', 3, ['n2']],
        ['n4', ['Sanitaire : conduites', 'Sanitär: Leitungen', 'Sanitari: condotte'], 'san', 3, ['n2']],
      ] },
      { name: ['Second œuvre', 'Ausbau', 'Finiture interne'], tasks: [
        ['n5', ['Plâtrerie', 'Gipserarbeiten', 'Gessatura'], 'plat', 5, ['n3', 'n4']],
        ['n6', ['Chape (si nécessaire)', 'Unterlagsboden (falls nötig)', 'Massetto (se necessario)'], 'chape', 2, ['n5']],
        ['n7', ['Carrelage', 'Plattenarbeiten', 'Piastrelle'], 'carr', 5, ['n6']],
        ['n8', ['Cuisine et agencement', 'Küche und Innenausbau', 'Cucina e arredamento'], 'menu', 3, ['n7']],
        ['n9', ['Appareils sanitaires', 'Sanitärapparate', 'Apparecchi sanitari'], 'san', 2, ['n7']],
        ['n10', ['Peinture', 'Malerarbeiten', 'Pittura'], 'peint', 4, ['n8', 'n9']],
        ['n11', ['Électricité : appareillage', 'Elektro: Apparate', 'Elettricità: apparecchi'], 'elec', 2, ['n10']],
        ['n12', ['Parquet et sols', 'Parkett und Bodenbeläge', 'Parquet e pavimenti'], 'sols', 3, ['n10']],
      ] },
      { name: END, tasks: [
        ['n13', ['Nettoyage final', 'Schlussreinigung', 'Pulizia finale'], 'inst', 1, ['n11', 'n12']],
        ['n14', RECEPTION, 'recep', 0, ['n13']],
      ] },
    ],
  },
];

export interface BuiltInTemplate {
  key: string;
  title: string;
  data: TemplateData;
}

const idx = (lang: string) => (lang === 'de' ? 1 : lang === 'it' ? 2 : 0);

function build(t: Tpl, lang: string): BuiltInTemplate {
  const i = idx(lang);
  return {
    key: t.key,
    title: t.title[i],
    data: {
      items: t.phases.flatMap((ph, n) => [
        { key: `${t.key}-p${n + 1}`, parent: null, kind: 'phase' as const, name: ph.name[i], trade: null, duration: null, offset: null },
        ...ph.tasks.map(([key, name, trade, days, after]) => ({
          key,
          parent: `${t.key}-p${n + 1}`,
          kind: (days ? 'task' : 'milestone') as ItemKind,
          name: name[i],
          trade: TRADES[trade][i],
          duration: days,
          offset: after?.length ? null : 0,
        })),
      ]),
      links: t.phases.flatMap((ph) => ph.tasks.flatMap(([key, , , , after]) => (after ?? []).map((a) => [a, key] as [string, string]))),
    },
  };
}

const VILLA_TITLE: L = ['Construction d’une villa', 'Bau eines Einfamilienhauses', 'Costruzione di una villa'];

// The built-in templates of the company's own trades only, in its
// language: an electrician gets the electrical ones, never masonry. The
// villa (and the renovation) belong to general contractors. No trade
// ticked: none, the company is asked to tick its trades first.
export function builtInTemplates(specialties: string[] | null | undefined, lang: string): BuiltInTemplate[] {
  const ticked = new Set(specialties ?? []);
  const mine = TPLS.filter((t) => t.specialties.some((s) => ticked.has(s))).map((t) => build(t, lang));
  if (ticked.has('entrepriseGenerale')) mine.unshift({ key: 'villa', title: VILLA_TITLE[idx(lang)], data: villaTemplate(lang) });
  return mine;
}

// The same templates as short text, sent with "Proposer avec l'IA" so the
// proposal stays within the company's trades and follows its models.
export function templatesForAi(list: BuiltInTemplate[]): string {
  return list
    .map((t) => {
      const lines = t.data.items
        .filter((i) => i.kind !== 'phase')
        .map((i) => `- ${i.name}${i.trade ? ` (${i.trade})` : ''}${i.kind === 'milestone' ? ' [jalon]' : ` ${i.duration} j`}`);
      return `${t.title} :\n${lines.join('\n')}`;
    })
    .join('\n\n')
    .slice(0, 6000);
}
