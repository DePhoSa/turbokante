// Neue Strecke: Datei in diesem Ordner anlegen und hier eintragen. Mehr ist nicht nötig.
import morgenwiese from './morgenwiese.js';
import brueckenschlag from './brueckenschlag.js';
import staubkessel from './staubkessel.js';
import frostgrat from './frostgrat.js';
import nachtwerk from './nachtwerk.js';

export const TRACKS = [morgenwiese, brueckenschlag, staubkessel, frostgrat, nachtwerk];
export const trackById = id => TRACKS.find(t => t.id === id);
