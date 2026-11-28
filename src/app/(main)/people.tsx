import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { Character } from '../../components/character/Character';
import { type, useTheme } from '../../components/theme';
import { Button, Card, Chip, Columns, Empty, Field, IconTap, ListRow, Row, Screen, Section, toast, useBreakpoint, usePageWidth } from '../../components/ui';
import { upsertPerson } from '../../lib/journal';
import { setState, useStore } from '../../lib/store';
import type { Person } from '../../lib/types';

const RELATIONS = ['family', 'partner', 'friend', 'child', 'grandchild', 'neighbour', 'colleague', 'carer'];

/** How the user feels when this person comes up: green = warm, sand = neutral, orange = complicated. */
function sentimentColor(v: number) {
  if (v > 0.35) return '#6DBE8A';
  if (v > 0.05) return '#B4DDB0';
  if (v > -0.25) return '#D9D1C6';
  if (v > -0.5) return '#F2B27A';
  return '#EC8A6E';
}

export default function People() {
  const t = useTheme();
  const people = useStore((s) => s.people);
  const userName = useStore((s) => s.user.name);
  const c = useStore((s) => s.character);
  const { wide } = useBreakpoint();
  const page = usePageWidth('wide');
  const [selected, setSelected] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [rel, setRel] = useState('friend');
  const [phone, setPhone] = useState('');

  // the map fills its column: the page on phones, the left half on big screens
  const size = Math.min(wide ? (page - 24) / 2 : page, wide ? 500 : 420);
  const cx = size / 2;
  const sorted = [...people].sort((a, b) => b.mentions - a.mentions).slice(0, 16);
  const maxM = Math.max(1, ...sorted.map((p) => p.mentions));
  const nodes = sorted.map((p, i) => {
    const angle = (i / Math.max(1, sorted.length)) * Math.PI * 2 - Math.PI / 2;
    // Closer to the centre = comes up more often.
    const r = size * 0.24 + (1 - p.mentions / maxM) * size * 0.16;
    return { p, x: cx + Math.cos(angle) * r, y: cx + Math.sin(angle) * r, rad: 16 + (p.mentions / maxM) * 10 };
  });
  const sel = people.find((p) => p.id === selected);

  return (
    <Screen
      size="wide"
      title="People"
      subtitle={`The people in your life, as ${c.name} understands them.`}
      right={<IconTap icon={adding ? 'close' : 'plus'} label={adding ? 'Cancel' : 'Add someone'} onPress={() => setAdding((a) => !a)} />}
    >
      <Columns
        left={
          <>
            {adding ? (
              <Card>
                <Field value={name} onChangeText={setName} placeholder="Name" autoFocus />
                <Field value={phone} onChangeText={setPhone} placeholder="Phone (optional)" keyboardType="phone-pad" />
                <Row>
                  {RELATIONS.map((r) => (
                    <Chip key={r} label={r} active={rel === r} onPress={() => setRel(r)} />
                  ))}
                </Row>
                <Button
                  label="Add"
                  disabled={!name.trim()}
                  onPress={() => {
                    upsertPerson({ name: name.trim(), relation: rel, phone: phone.trim() || undefined, sentiment: 0.3 });
                    toast(`Added ${name.trim()}`, 'people');
                    setName('');
                    setPhone('');
                    setAdding(false);
                  }}
                />
              </Card>
            ) : null}

            {sorted.length === 0 ? (
              <View style={{ alignItems: 'center', gap: 4, paddingVertical: 12 }}>
                <Character look={c} view="close" expression="thinking" size={140} />
                <Text style={[type.body, { color: t.sub, textAlign: 'center' }]}>Talk about the people you love (“my daughter Anna called today”) and they’ll appear here.</Text>
              </View>
            ) : (
              <View style={{ alignItems: 'center', gap: 8 }}>
                <View style={{ width: size, height: size }}>
                  <Svg width={size} height={size}>
                    <Circle cx={cx} cy={cx} r={size * 0.2} stroke={t.border} fill="none" />
                    <Circle cx={cx} cy={cx} r={size * 0.4} stroke={t.border} fill="none" />
                    {nodes.map((n) => (
                      <Line key={`l${n.p.id}`} x1={cx} y1={cx} x2={n.x} y2={n.y} stroke={t.border} strokeWidth={1 + (n.p.mentions / maxM) * 2} />
                    ))}
                    <Circle cx={cx} cy={cx} r={30} fill={t.accent} />
                    <SvgText x={cx} y={cx + 5} fontSize={13} fontWeight="600" fill="#FFFFFF" textAnchor="middle" fontFamily="System, sans-serif">
                      {(userName || 'You').slice(0, 8)}
                    </SvgText>
                    {nodes.map((n) => (
                      <Circle key={n.p.id} cx={n.x} cy={n.y} r={n.rad} fill={sentimentColor(n.p.sentiment)} stroke={selected === n.p.id ? t.text : t.bg} strokeWidth={selected === n.p.id ? 3 : 3} />
                    ))}
                    {nodes.map((n) => (
                      <SvgText key={`t${n.p.id}`} x={n.x} y={n.y + n.rad + 15} fontSize={12} fill={t.text} textAnchor="middle" fontFamily="System, sans-serif">
                        {n.p.name}
                      </SvgText>
                    ))}
                  </Svg>
                  {/* Tap targets as plain views: SVG press handlers are unreliable on web. */}
                  {nodes.map((n) => (
                    <Pressable
                      key={`p${n.p.id}`}
                      accessibilityLabel={`${n.p.name}, ${n.p.relation ?? 'person'}`}
                      onPress={() => setSelected(n.p.id)}
                      style={{ position: 'absolute', left: n.x - n.rad - 6, top: n.y - n.rad - 6, width: (n.rad + 6) * 2, height: (n.rad + 6) * 2 + 14, borderRadius: n.rad + 6 }}
                    />
                  ))}
                </View>
                <Text style={[type.small, { color: t.sub, textAlign: 'center' }]}>Closer comes up more often · green feels warm · orange feels complicated</Text>
              </View>
            )}
          </>
        }
        right={
          <>
            {sel ? <PersonCard p={sel} onClose={() => setSelected(undefined)} /> : null}

            {people.length > 0 ? (
              <Section label="Everyone">
                {[...people]
                  .sort((a, b) => b.lastMentioned - a.lastMentioned)
                  .map((p, i) => (
                    <ListRow
                      key={p.id}
                      first={i === 0}
                      lead={<View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: sentimentColor(p.sentiment) }} />}
                      title={p.name}
                      subtitle={p.relation}
                      right={<Text style={[type.small, { color: t.sub }]}>{p.mentions}×</Text>}
                      chevron
                      onPress={() => setSelected(p.id)}
                    />
                  ))}
              </Section>
            ) : (
              <Empty>No one yet. Tap + to add someone.</Empty>
            )}
          </>
        }
      />
    </Screen>
  );
}

function PersonCard({ p, onClose }: { p: Person; onClose: () => void }) {
  const t = useTheme();
  const last = Math.round((Date.now() - p.lastMentioned) / 86400e3);
  return (
    <Card style={{ borderColor: t.text }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.h2, { color: t.text }]}>{p.name}</Text>
          <Text style={[type.small, { color: t.sub }]}>
            {p.relation ? `${p.relation} · ` : ''}mentioned {p.mentions} time{p.mentions === 1 ? '' : 's'} · last {last === 0 ? 'today' : `${last} days ago`}
          </Text>
        </View>
        <IconTap icon="close" label="Close" size={20} color={t.sub} onPress={onClose} />
      </View>
      {p.notes.length ? (
        p.notes.slice(-5).map((n, i) => (
          <Text key={i} style={[type.body, { color: t.text }]}>
            {n}
          </Text>
        ))
      ) : (
        <Text style={[type.small, { color: t.sub }]}>No notes yet.</Text>
      )}
      <Row>
        {p.phone ? (
          <>
            <Button label="Call" kind="secondary" onPress={() => Linking.openURL(`tel:${p.phone}`)} />
            <Button label="Text" kind="secondary" onPress={() => Linking.openURL(`sms:${p.phone}`)} />
          </>
        ) : null}
        <Button
          label="Forget"
          kind="danger"
          onPress={() => {
            setState((s) => ({ people: s.people.filter((x) => x.id !== p.id) }));
            toast(`Forgot ${p.name}`, 'trash');
            onClose();
          }}
        />
      </Row>
    </Card>
  );
}
