import type { ThemeColors } from '@/modules/ui/theme.constants';
import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useAppTranslations } from '@/modules/i18n/hooks/use-app-translations';
import { useAlert } from '@/modules/ui/providers/alert-provider';
import { useThemeColor } from '@/modules/ui/providers/use-theme-color';

export function FolderNameDialog({
  visible,
  title,
  defaultName,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  defaultName: string;
  onConfirm: (name: string) => void;
  onCancel: () => void;
}) {
  const t = useAppTranslations();
  const themeColors = useThemeColor();
  const { showAlert } = useAlert();
  const styles = createStyles({ themeColors });
  const [name, setName] = useState(defaultName);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (visible) {
      setName(defaultName);
    }
  }, [visible, defaultName]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      onShow={() => {
        setTimeout(() => inputRef.current?.focus(), 100);
      }}
    >
      <TouchableWithoutFeedback onPress={onCancel}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View style={styles.content}>
              <Text style={styles.title}>{title}</Text>
              <TextInput
                ref={inputRef}
                value={name}
                onChangeText={setName}
                placeholder={t.folders.namePlaceholder}
                placeholderTextColor={themeColors.mutedForeground}
                style={styles.input}
              />
              <View style={styles.actions}>
                <TouchableOpacity onPress={onCancel} style={styles.button}>
                  <Text style={styles.buttonText}>{t.common.cancel}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    if (name.trim() === '') {
                      showAlert({ title: t.common.invalidName, message: t.folders.nameRequired });
                      return;
                    }
                    onConfirm(name.trim());
                  }}
                  style={styles.button}
                >
                  <Text style={[styles.buttonText, styles.confirmText]}>{t.common.save}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

function createStyles({ themeColors }: { themeColors: ThemeColors }) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      justifyContent: 'center',
      padding: 24,
    },
    content: {
      backgroundColor: themeColors.background,
      borderRadius: 12,
      padding: 16,
      gap: 12,
    },
    title: {
      fontSize: 18,
      fontWeight: '600',
      color: themeColors.foreground,
    },
    input: {
      borderWidth: 1,
      borderColor: themeColors.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: themeColors.foreground,
      fontSize: 16,
    },
    actions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 12,
    },
    button: {
      paddingVertical: 8,
      paddingHorizontal: 4,
    },
    buttonText: {
      fontSize: 16,
      color: themeColors.mutedForeground,
    },
    confirmText: {
      color: themeColors.primary,
      fontWeight: '600',
    },
  });
}
