import type { ApiClient } from '@/modules/api/api.client';
import type { NoteAiAction, NoteDocumentLink } from '../notes.services';
import { useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync } from 'expo-audio';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { assistNote, fetchNoteAiStatus, findNoteDocuments } from '../notes.services';

const ACTIONS: { action: NoteAiAction; label: string }[] = [
  { action: 'cleanup', label: 'Clean up' },
  { action: 'summarize', label: 'Summarize' },
  { action: 'checklist', label: 'Checklist' },
  { action: 'tags', label: '#tags' },
];

export function NoteHelper({
  organizationId,
  apiClient,
  text,
  ink,
  muted,
  onApply,
  onRecorded,
  onAttach,
}: {
  organizationId: string;
  apiClient: ApiClient;
  text: string;
  ink: string;
  muted: string;
  onApply: (suggestion: string) => void;
  onRecorded: (uri: string) => Promise<void>;
  onAttach: (documentId: string) => Promise<void>;
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY ?? RecordingPresets.LOW_QUALITY!);
  const [recording, setRecording] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [suggestion, setSuggestion] = useState<string>();
  const [notice, setNotice] = useState('');
  const [matches, setMatches] = useState<NoteDocumentLink[]>([]);
  const [busy, setBusy] = useState(false);

  const toggleRecording = async () => {
    if (recording) {
      await recorder.stop();
      setRecording(false);
      if (recorder.uri) {
        await onRecorded(recorder.uri);
      }
      return;
    }

    const permission = await requestRecordingPermissionsAsync();

    if (!permission.granted) {
      setNotice('Microphone access is needed to record a voice note.');
      return;
    }

    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecording(true);
  };

  const run = async (action: NoteAiAction) => {
    setBusy(true);
    setNotice('');

    try {
      const status = await fetchNoteAiStatus({ organizationId, apiClient });

      if (!status.chat) {
        setSuggestion(undefined);
        setNotice('The Mac mini helper is offline. Your note is unchanged.');
        return;
      }

      const result = await assistNote({
        organizationId,
        apiClient,
        action,
        text,
        prompt: action === 'prompt' ? prompt : undefined,
      });

      if (!result.available || !result.suggestion) {
        setNotice('The Mac mini helper is offline. Your note is unchanged.');
        return;
      }

      setSuggestion(result.suggestion);
    } catch {
      setNotice('The Mac mini helper is offline. Your note is unchanged.');
    } finally {
      setBusy(false);
    }
  };

  const find = async () => {
    if (prompt.trim().length === 0) {
      return;
    }

    setBusy(true);

    try {
      const result = await findNoteDocuments({ organizationId, apiClient, query: prompt.trim() });
      setMatches(result.documents);
      setNotice(result.usedAi ? '' : 'The Mac mini is offline, so these matches are from a keyword search.');
    } catch {
      setNotice('Document search is unavailable right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Pressable onPress={() => void toggleRecording()}>
          <Text style={[styles.action, { color: ink }]}>{recording ? 'Stop' : 'Voice note'}</Text>
        </Pressable>
        {ACTIONS.map((item) => (
          <Pressable key={item.action} disabled={busy} onPress={() => void run(item.action)}>
            <Text style={[styles.action, { color: ink }]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={prompt}
        onChangeText={setPrompt}
        placeholder="Ask the helper, or describe a document"
        placeholderTextColor={muted}
        style={[styles.input, { color: ink, borderColor: muted }]}
      />
      <View style={styles.row}>
        <Pressable disabled={busy} onPress={() => void run('prompt')}>
          <Text style={[styles.action, { color: ink }]}>Ask</Text>
        </Pressable>
        <Pressable disabled={busy} onPress={() => void find()}>
          <Text style={[styles.action, { color: ink }]}>Find</Text>
        </Pressable>
      </View>
      {suggestion ? (
        <View>
          <Text style={{ color: ink }}>{suggestion}</Text>
          <Pressable onPress={() => onApply(suggestion)}>
            <Text style={[styles.action, { color: ink }]}>Apply</Text>
          </Pressable>
        </View>
      ) : null}
      {matches.map((document) => (
        <Pressable key={document.id} onPress={() => void onAttach(document.id)}>
          <Text style={{ color: ink }}>
            {document.name} · Attach
          </Text>
        </Pressable>
      ))}
      {notice ? <Text style={{ color: muted }}>{notice}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, marginTop: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  action: { fontSize: 13, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
});
