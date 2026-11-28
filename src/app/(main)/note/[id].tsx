import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Text, TextInput, View } from 'react-native';
import { Highlighted, MarkLegend } from '../../../components/Highlighted';
import { type, useTheme } from '../../../components/theme';
import { Button, Empty, IconTap, Screen, toast } from '../../../components/ui';
import { noteMood } from '../../../lib/feeling';
import { titleFrom } from '../../../lib/highlight';
import { deleteNote, updateNote } from '../../../lib/journal';
import { MOOD_META } from '../../../lib/persona';
import { useStore } from '../../../lib/store';

/** One note: read it with its important words highlighted, or edit it. */
export default function NotePage() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const note = useStore((s) => s.notes.find((n) => n.id === id));
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  if (!note) {
    return (
      <Screen title="Note">
        <Empty>This note was deleted.</Empty>
      </Screen>
    );
  }

  const edit = () => {
    setTitle(note.title ?? titleFrom(note.text));
    setBody(note.text);
    setEditing(true);
  };
  const save = () => {
    const text = body.trim();
    if (!text) return;
    updateNote(note.id, { text, title: title.trim() || titleFrom(text), mood: noteMood(text) });
    setEditing(false);
    toast('Saved');
  };
  const remove = () => {
    const go = () => {
      deleteNote(note.id);
      router.canGoBack() ? router.back() : router.replace('/notes');
    };
    if (Platform.OS === 'web') go();
    else Alert.alert('Delete this note?', 'It can’t be brought back.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
  };

  const when = new Date(note.createdAt).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  const mood = note.mood ? MOOD_META[note.mood] : undefined;
  const field = { backgroundColor: t.card, borderRadius: 18, borderWidth: 1, borderColor: t.border, paddingHorizontal: 16, color: t.text } as const;

  return (
    <Screen
      title=""
      right={
        editing ? (
          <IconTap icon="close" label="Cancel editing" onPress={() => setEditing(false)} />
        ) : (
          <>
            <IconTap icon="trash" label="Delete note" color={t.sub} onPress={remove} />
            <IconTap icon="pencil" label="Edit note" onPress={edit} />
          </>
        )
      }
    >
      {editing ? (
        <View style={{ gap: 12 }}>
          <TextInput value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={t.sub} style={[field, { fontSize: 22, fontWeight: '700', paddingVertical: 12 }]} />
          <TextInput value={body} onChangeText={setBody} multiline autoFocus placeholder="Your note" placeholderTextColor={t.sub} style={[field, { fontSize: 18, lineHeight: 27, minHeight: 260, paddingVertical: 14, textAlignVertical: 'top' }]} />
          <Button label="Save" onPress={save} disabled={!body.trim()} />
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          <View style={{ gap: 6 }}>
            <Text style={[type.title, { color: t.text }]}>{note.title ?? titleFrom(note.text)}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={[type.small, { color: t.sub }]}>{when}</Text>
              {mood ? (
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#2B2730', backgroundColor: `${mood.color}66`, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' }}>
                  {mood.emoji} {mood.label}
                </Text>
              ) : null}
            </View>
          </View>
          {/* tap the text to edit it */}
          <Text onPress={edit} suppressHighlighting>
            <Highlighted text={note.text} style={{ fontSize: 19, lineHeight: 30, color: t.text }} />
          </Text>
          <MarkLegend />
          {note.updatedAt && note.updatedAt - note.createdAt > 60e3 ? <Text style={[type.small, { color: t.faint }]}>Edited</Text> : null}
        </View>
      )}
    </Screen>
  );
}
