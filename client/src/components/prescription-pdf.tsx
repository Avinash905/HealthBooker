/**
 * Loaded only when someone asks for a PDF. The fonts are Noto Sans (SIL Open Font License), which
 * covers the rupee sign, Devanagari and Telugu; the PDF's built-in Helvetica has none of them.
 */
import { Document, Font, Page, pdf, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { AppointmentDto } from '@healthbooker/shared';
import devanagari400 from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff?url';
import devanagari700 from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-700-normal.woff?url';
import telugu400 from '@fontsource/noto-sans-telugu/files/noto-sans-telugu-telugu-400-normal.woff?url';
import telugu700 from '@fontsource/noto-sans-telugu/files/noto-sans-telugu-telugu-700-normal.woff?url';
import greek400 from '@fontsource/noto-sans/files/noto-sans-greek-400-normal.woff?url';
import greek700 from '@fontsource/noto-sans/files/noto-sans-greek-700-normal.woff?url';
import latinExt400 from '@fontsource/noto-sans/files/noto-sans-latin-ext-400-normal.woff?url';
import latinExt700 from '@fontsource/noto-sans/files/noto-sans-latin-ext-700-normal.woff?url';
import latin400 from '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff?url';
import latin700 from '@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff?url';
import { formatLongDate } from '@/lib/format';

const FONTS = [
  ['Noto Latin', latin400, latin700],
  ['Noto Latin Extended', latinExt400, latinExt700],
  ['Noto Greek', greek400, greek700],
  ['Noto Devanagari', devanagari400, devanagari700],
  ['Noto Telugu', telugu400, telugu700],
] as const;

for (const [family, regular, bold] of FONTS) {
  Font.register({
    family,
    fonts: [
      { src: regular, fontWeight: 400 },
      { src: bold, fontWeight: 700 },
    ],
  });
}
// Hyphenating would split Indian-script words inside a syllable, so only very long runs are broken.
Font.registerHyphenationCallback((word) => (/^[!-~]{32,}$/.test(word) ? word.match(/.{1,24}/g)! : [word]));

const styles = StyleSheet.create({
  page: {
    padding: 48,
    paddingBottom: 72,
    fontSize: 11,
    color: '#0F1F1C',
    fontFamily: FONTS.map(([family]) => family),
    lineHeight: 1.5,
  },
  brand: { fontSize: 20, fontWeight: 700, color: '#0F766E' },
  muted: { color: '#5B6B68' },
  bold: { fontWeight: 700 },
  rule: { borderBottomWidth: 2, borderBottomColor: '#0F766E', marginVertical: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 24 },
  heading: { fontSize: 13, fontWeight: 700, marginTop: 20, marginBottom: 6 },
  item: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#E3EAE8' },
  footer: { position: 'absolute', bottom: 32, left: 48, right: 48, fontSize: 9, color: '#5B6B68' },
});

function Prescription({ appointment }: { appointment: AppointmentDto }) {
  const { doctor, patient, prescription, notes } = appointment;
  return (
    <Document title={`Prescription from ${doctor.name}`}>
      <Page size="A4" style={styles.page}>
        <Text style={styles.brand}>HealthBooker</Text>
        <View style={styles.rule} />
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bold}>{doctor.name}</Text>
            <Text style={styles.muted}>{doctor.specialty}</Text>
            <Text style={styles.muted}>
              {doctor.clinic.name}, {doctor.clinic.city}
            </Text>
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Text style={styles.bold}>{patient.name}</Text>
            <Text style={styles.muted}>{formatLongDate(appointment.start)}</Text>
          </View>
        </View>

        {notes ? (
          <View>
            <Text style={styles.heading}>Notes</Text>
            <Text>{notes}</Text>
          </View>
        ) : null}

        {prescription.length > 0 ? (
          <View>
            <Text style={styles.heading}>Prescription</Text>
            {prescription.map((item, i) => (
              <View key={i} style={styles.item} wrap={false}>
                <Text style={styles.bold}>
                  {i + 1}. {item.medicine}, {item.dosage}
                </Text>
                <Text>
                  {item.frequency} for {item.duration}
                </Text>
                {item.instructions ? <Text style={styles.muted}>{item.instructions}</Text> : null}
              </View>
            ))}
          </View>
        ) : null}

        <Text style={styles.footer} fixed>
          Demo document from a portfolio project. It is not a real prescription and cannot be used to get
          medicine.
        </Text>
      </Page>
    </Document>
  );
}

export async function downloadPrescription(appointment: AppointmentDto) {
  const blob = await pdf(<Prescription appointment={appointment} />).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `prescription-${appointment.start.slice(0, 10)}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
