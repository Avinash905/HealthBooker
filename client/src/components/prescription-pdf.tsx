import { Document, Page, pdf, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { AppointmentDto } from '@healthbooker/shared';
import { formatLongDate } from '@/lib/format';

const styles = StyleSheet.create({
  page: { padding: 48, fontSize: 11, color: '#0F1F1C', fontFamily: 'Helvetica', lineHeight: 1.5 },
  brand: { fontSize: 20, fontFamily: 'Helvetica-Bold', color: '#0F766E' },
  muted: { color: '#5B6B68' },
  bold: { fontFamily: 'Helvetica-Bold' },
  rule: { borderBottomWidth: 2, borderBottomColor: '#0F766E', marginVertical: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 24 },
  heading: { fontSize: 13, fontFamily: 'Helvetica-Bold', marginTop: 20, marginBottom: 6 },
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
