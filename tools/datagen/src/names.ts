import { digits, pick, type Rng } from './random.ts';

export const FIRST_NAMES = [
  'Ahmet', 'Mehmet', 'Mustafa', 'Ali', 'Hüseyin', 'Hasan', 'İbrahim', 'Murat', 'Emre', 'Burak',
  'Ayşe', 'Fatma', 'Zeynep', 'Elif', 'Emine', 'Hatice', 'Merve', 'Esra', 'Seda', 'Gülşen',
  'Kemal', 'Serkan', 'Onur', 'Cem', 'Deniz', 'Tolga', 'Selin', 'Ebru', 'Özlem', 'Kübra',
] as const;

export const SURNAMES = [
  'Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Yıldırım', 'Öztürk', 'Aydın', 'Özdemir',
  'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek',
  'Polat', 'Erdoğan', 'Korkmaz', 'Karaca', 'Güneş', 'Aksoy', 'Tekin', 'Uçar', 'Bulut', 'Ekinci',
  'Avcı', 'Kaplan', 'Taş', 'Sarı', 'Bozkurt', 'Ünal', 'Akın', 'Tunç', 'Turan', 'Güler',
] as const;

export function personName(rng: Rng): string {
  return `${pick(rng, FIRST_NAMES)} ${pick(rng, SURNAMES)}`;
}

/** Turkish mobile number, e.g. `0532 418 27 90`. */
export function mobilePhone(rng: Rng): string {
  const operator = pick(rng, ['530', '532', '533', '535', '541', '542', '544', '505', '506', '555']);
  const rest = digits(rng, 7);
  return `0${operator} ${rest.slice(0, 3)} ${rest.slice(3, 5)} ${rest.slice(5)}`;
}

/** Picks a value not yet in `used`, retrying the generator. */
export function unique(used: Set<string>, make: () => string): string {
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const value = make();
    if (!used.has(value)) {
      used.add(value);
      return value;
    }
  }
  throw new Error('could not generate a unique value');
}
