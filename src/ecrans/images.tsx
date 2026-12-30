import { Camera, CameraOff, Flashlight, Images, Smile, SwitchCamera, Trash2, X, Zap, ZoomIn, ZoomOut } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent, type ReactNode } from 'react';
import { aller, retour } from '../lib/chemin';
import { actualiserProfil, compte, garderPhoto, photoEnAttente } from '../lib/compte';
import { local } from '../lib/local';
import { codeDuQr } from '../lib/regles';
import { sentir } from '../lib/sensations';
import * as serveur from '../lib/serveur';
import { Avatar, Bouton, Ligne, Message, Nav, Pastille, Rond } from '../ui/base';
import { dire } from '../ui/calques';
import { direErreur } from '../ui/erreurs';

type Torche = { torch?: boolean };
/** Ouvre la caméra et la coupe en quittant l'écran. */
function useCamera(face: 'user' | 'environment') {
  const video = useRef<HTMLVideoElement>(null);
  const piste = useRef<MediaStreamTrack | null>(null);
  const [refusee, setRefusee] = useState(false);
  const [torche, setTorche] = useState<boolean | null>(null);
  useEffect(() => {
    let la = true;
    let flux: MediaStream | undefined;
    const demande = navigator.mediaDevices?.getUserMedia({ video: { facingMode: face, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false }) ?? Promise.reject(new Error('absente'));
    demande.then(async (f) => {
      if (!la) return f.getTracks().forEach((t) => t.stop());
      flux = f;
      piste.current = f.getVideoTracks()[0];
      setTorche((piste.current.getCapabilities?.() as Torche | undefined)?.torch ? false : null);
      if (video.current) { video.current.srcObject = f; await video.current.play().catch(() => {}); }
    }, () => la && setRefusee(true));
    return () => { la = false; flux?.getTracks().forEach((t) => t.stop()); };
  }, [face]);
  const allumer = () => { const v = !torche; void piste.current?.applyConstraints({ advanced: [{ torch: v } as MediaTrackConstraintSet] }).then(() => setTorche(v), () => {}); };
  return { video, refusee, torche, allumer };
}

export function Scanner() {
  const { video, refusee, torche, allumer } = useCamera('environment');
  useEffect(() => {
    if (refusee) return;
    let la = true;
    let t = 0;
    let dernier = '';
    const toile = document.createElement('canvas');
    const stylo = toile.getContext('2d', { willReadFrequently: true })!;
    const trouve = (texte: string) => {
      const code = codeDuQr(texte);
      if (code) { la = false; sentir('succes'); aller(`/r/${code}`, { remplacer: true }); }
      else if (texte !== dernier) { dernier = texte; dire('Ce n’est pas un salon GlaGlaGames', true); }
    };
    void import('jsqr').then(({ default: lire }) => {
      const pas = () => {
        if (!la) return;
        const v = video.current;
        if (v && v.readyState >= 2 && v.videoWidth) {
          const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
          toile.width = v.videoWidth * k;
          toile.height = v.videoHeight * k;
          stylo.drawImage(v, 0, 0, toile.width, toile.height);
          const r = lire(stylo.getImageData(0, 0, toile.width, toile.height).data, toile.width, toile.height, { inversionAttempts: 'dontInvert' });
          if (r?.data) trouve(r.data);
        }
        t = window.setTimeout(pas, 180);
      };
      pas();
    });
    return () => { la = false; clearTimeout(t); };
  }, [refusee, video]);
  if (refusee) return <CameraRefusee boutons={<Bouton onClick={() => aller('/rejoindre', { remplacer: true, sens: 0 })}>Entrer le code</Bouton>} fin="Autorise&#8209;la dans les réglages du téléphone, ou tape le code du salon." />;
  return (
    <>
      <div className="plein"><video ref={video} playsInline muted aria-hidden /><motion.div className="trou" style={{ width: 'min(260px, 66%)', aspectRatio: 1, borderRadius: 40, x: '-50%', y: '-50%', transform: undefined }} initial={{ scale: 1.25, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }} /></div>
      <div className="corps sur">
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><Rond icone={X} classe="verre" nom="Fermer" onClick={() => retour('/rejoindre')} />{torche !== null && <Rond icone={Flashlight} classe="verre" nom={torche ? 'Éteindre la lampe' : 'Allumer la lampe'} onClick={allumer} />}</div>
        <p style={{ marginTop: '6vh', textAlign: 'center', fontSize: 19, fontWeight: 600 }}>Vise le QR code du salon</p>
        <div className="pousse"><Bouton genre="sec" onClick={() => aller('/rejoindre', { remplacer: true, sens: 0 })}>Entrer le code</Bouton></div>
      </div>
    </>
  );
}
const CameraRefusee = ({ boutons, fin }: { boutons: ReactNode; fin: string }) => <Message symbole={<Pastille icone={CameraOff} />} titre="Caméra bloquée" boutons={<>{boutons}<Bouton genre="sec" onClick={() => retour('/')}>Plus tard</Bouton></>}>{fin}</Message>;

/** Choisir, prendre, puis cadrer sa photo. */
export function Photo() {
  const { etat, profil } = compte.utiliser();
  const attente = photoEnAttente.utiliser();
  const l = local.utiliser();
  const [etape, setEtape] = useState<'choix' | 'camera' | 'cadre'>('choix');
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [attend, setAttend] = useState(false);
  const fichier = useRef<HTMLInputElement>(null);
  const avecCompte = etat === 'compte';
  const aPhoto = avecCompte ? !!profil?.photo : !!attente.image;
  const fin = () => retour(avecCompte ? '/profil' : '/compte');

  const ouvrir = async (b: Blob) => {
    const img = new Image();
    img.src = URL.createObjectURL(b);
    try { await img.decode(); setImage(img); setEtape('cadre'); } catch { dire('Cette image ne s’ouvre pas', true); }
  };
  const choisi = (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void ouvrir(f); };
  const utiliser = async (b: Blob) => {
    if (!avecCompte) { garderPhoto(b); return fin(); }
    setAttend(true);
    try { await serveur.envoyerPhoto(b, profil?.photo ?? null); await actualiserProfil(); fin(); } catch (e) { direErreur(e); } finally { setAttend(false); }
  };
  const retirer = async (versEmoji: boolean) => {
    if (avecCompte) { try { if (profil?.photo) { await serveur.retirerPhoto(profil.photo); await actualiserProfil(); } } catch (e) { return direErreur(e); } } else garderPhoto(null);
    if (versEmoji && avecCompte) aller('/prenom', { remplacer: true });
    else fin();
  };
  const entree = <input ref={fichier} type="file" accept="image/*" className="sr" aria-label="Choisir une image" tabIndex={-1} onChange={choisi} />;

  if (etape === 'camera') return <>{entree}<PrendrePhoto fermer={() => setEtape('choix')} galerie={() => fichier.current?.click()} prise={(b) => void ouvrir(b)} /></>;
  if (etape === 'cadre' && image) return <Cadrer image={image} attend={attend} reprendre={() => setEtape('choix')} utiliser={(b) => void utiliser(b)} />;
  return (
    <div className="corps centre">
      {entree}
      <Nav titre="Photo de profil" versRetour={avecCompte ? '/profil' : '/compte'} />
      <motion.div style={{ marginTop: '5vh' }} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
        <Avatar emoji={avecCompte ? l.emoji : undefined} initiale={avecCompte ? undefined : l.prenom || '?'} photo={profil?.photo} adresse={attente.adresse} taille={Math.min(208, innerHeight * 0.24)} />
      </motion.div>
      <p className="sous" style={{ marginTop: 24 }}>Tes amis la verront dans le salon.</p>
      <div className="pousse">
        <div className="bloc" style={{ background: 'var(--feuille)' }}>
          <Ligne icone={Camera} onClick={() => setEtape('camera')}>Prendre une photo</Ligne>
          <Ligne icone={Images} onClick={() => fichier.current?.click()}>Choisir dans la galerie</Ligne>
          <Ligne icone={Smile} onClick={() => void retirer(true)}>Garder un emoji</Ligne>
          {aPhoto && <Ligne icone={Trash2} danger onClick={() => void retirer(false)}>Supprimer la photo</Ligne>}
        </div>
        <Bouton genre="sec" onClick={fin}>Annuler</Bouton>
      </div>
    </div>
  );
}

function PrendrePhoto({ fermer, galerie, prise }: { fermer: () => void; galerie: () => void; prise: (b: Blob) => void }) {
  const [face, setFace] = useState<'user' | 'environment'>('user');
  const { video, refusee, torche, allumer } = useCamera(face);
  const [eclair, setEclair] = useState(0);
  if (refusee) return <CameraRefusee boutons={<Bouton icone={Images} onClick={galerie}>Ouvrir la galerie</Bouton>} fin="Autorise&#8209;la dans les réglages du téléphone, ou choisis une photo déjà prise." />;
  const prendre = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const s = c.getContext('2d')!;
    // La photo garde le sens du miroir : c'est ce qu'on voyait à l'écran.
    if (face === 'user') { s.translate(c.width, 0); s.scale(-1, 1); }
    s.drawImage(v, 0, 0);
    setEclair((n) => n + 1);
    c.toBlob((b) => b && setTimeout(() => prise(b), 160), 'image/jpeg', 0.92);
  };
  return (
    <>
      <div className="plein"><video ref={video} className={face === 'user' ? 'miroir' : ''} playsInline muted aria-hidden /><div className="trou" style={{ width: 'min(330px, 85%)', aspectRatio: 1, borderRadius: '50%' }} /></div>
      {eclair > 0 && <motion.div key={eclair} style={{ position: 'absolute', inset: 0, background: '#fff', pointerEvents: 'none' }} initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} transition={{ duration: 0.35 }} />}
      <div className="corps sur">
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><Rond icone={X} classe="verre" nom="Fermer la caméra" onClick={fermer} />{torche !== null && <Rond icone={Zap} classe="verre" nom={torche ? 'Éteindre le flash' : 'Activer le flash'} onClick={allumer} />}</div>
        <p style={{ marginTop: '4vh', textAlign: 'center', fontSize: 19, fontWeight: 600 }}>Place ton visage dans le cercle</p>
        <div className="pousse" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: '24px 14px 12px' }}>
          <Rond icone={Images} classe="verre moyen" nom="Choisir dans la galerie" onClick={galerie} />
          <button type="button" className="declencheur" aria-label="Prendre la photo" onClick={prendre}><i /></button>
          <Rond icone={SwitchCamera} classe="verre moyen" nom="Changer de caméra" onClick={() => setFace(face === 'user' ? 'environment' : 'user')} />
        </div>
      </div>
    </>
  );
}

const MAX_ZOOM = 3;
function Cadrer({ image, attend, reprendre, utiliser }: { image: HTMLImageElement; attend: boolean; reprendre: () => void; utiliser: (b: Blob) => void }) {
  const cadre = useRef<HTMLDivElement>(null);
  const [v, setV] = useState({ x: 0, y: 0, zoom: 1 });
  const [cercle, setCercle] = useState(310);
  useEffect(() => {
    const mesurer = () => cadre.current && setCercle(cadre.current.clientWidth * 0.886);
    mesurer();
    addEventListener('resize', mesurer);
    return () => removeEventListener('resize', mesurer);
  }, []);
  // À zoom 1, le petit côté de l'image remplit juste le cercle.
  const base = cercle / Math.min(image.naturalWidth, image.naturalHeight);
  const borner = (n: typeof v) => {
    const zoom = Math.min(MAX_ZOOM, Math.max(1, n.zoom));
    const mx = Math.max(0, (image.naturalWidth * base * zoom - cercle) / 2);
    const my = Math.max(0, (image.naturalHeight * base * zoom - cercle) / 2);
    return { zoom, x: Math.min(mx, Math.max(-mx, n.x)), y: Math.min(my, Math.max(-my, n.y)) };
  };
  const doigts = useRef(new Map<number, { x: number; y: number }>());
  const bouge = (e: PointerEvent) => {
    const d = doigts.current;
    const avant = d.get(e.pointerId);
    if (!avant) return;
    const ici = { x: e.clientX, y: e.clientY };
    const autre = [...d].find(([k]) => k !== e.pointerId)?.[1];
    d.set(e.pointerId, ici);
    if (autre) {
      const r = Math.hypot(ici.x - autre.x, ici.y - autre.y) / Math.max(1, Math.hypot(avant.x - autre.x, avant.y - autre.y));
      setV((n) => borner({ ...n, zoom: n.zoom * r }));
    } else setV((n) => borner({ ...n, x: n.x + ici.x - avant.x, y: n.y + ici.y - avant.y }));
  };
  const lacher = (e: PointerEvent) => doigts.current.delete(e.pointerId);
  const couper = () => {
    const taille = 512;
    const c = document.createElement('canvas');
    c.width = c.height = taille;
    const s = c.getContext('2d')!;
    const k = (base * v.zoom * taille) / cercle;
    const w = image.naturalWidth * k;
    const h = image.naturalHeight * k;
    s.drawImage(image, (taille - w) / 2 + (v.x * taille) / cercle, (taille - h) / 2 + (v.y * taille) / cercle, w, h);
    c.toBlob((b) => b && utiliser(b), 'image/jpeg', 0.85);
  };
  return (
    <div className="corps">
      <Nav titre="Cadrer la photo" versRetour={reprendre} />
      <div ref={cadre} className="cadre" style={{ marginTop: 16, maxHeight: '58vh' }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); doigts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove={bouge} onPointerUp={lacher} onPointerCancel={lacher}>
        <img src={image.src} alt="Ta photo à cadrer" style={{ width: image.naturalWidth * base, transform: `translate(calc(-50% + ${v.x}px), calc(-50% + ${v.y}px)) scale(${v.zoom})` }} />
        <div className="trou" />
      </div>
      <p className="sous" style={{ marginTop: 20 }}>Déplace la photo avec ton doigt.</p>
      <div className="gris" style={{ margin: '10px 6px 0', display: 'flex', alignItems: 'center', gap: 12 }}><ZoomOut size={22} strokeWidth={1.8} /><input type="range" aria-label="Zoom" min={1} max={MAX_ZOOM} step={0.01} value={v.zoom} onChange={(e) => setV((n) => borner({ ...n, zoom: Number(e.target.value) }))} /><ZoomIn size={22} strokeWidth={1.8} /></div>
      <div className="pousse" style={{ flexDirection: 'row' }}><Bouton genre="sec" onClick={reprendre}>Reprendre</Bouton><Bouton attend={attend} onClick={couper}>Utiliser</Bouton></div>
    </div>
  );
}
