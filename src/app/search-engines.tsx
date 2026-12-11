import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useState } from 'react';

import { ScreenContainer } from '@/components/ui/screen-container';
import { haptics } from '@/components/ui/haptics';
import { Row, RowGroup } from '@/components/ui/rows';
import { Symbol } from '@/components/ui/symbol';
import { FontSize, Radius, Spacing } from '@/constants/theme';
import { searchEngineActions } from '@/store/actions';
import { getSearchEngines } from '@/store/selectors';
import { useAppState } from '@/store/store';
import { useTheme } from '@/theme/use-theme';

export default function SearchEnginesScreen() {
  const { palette } = useTheme();
  const state = useAppState();
  const profileId = state.activeProfileId;
  const profile = state.profiles.find((item) => item.id === profileId);
  const engines = getSearchEngines(state, profileId);
  const currentId = profile?.settings.searchEngineId;
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');

  const add = () => {
    const template = url.trim();
    if (!name.trim() || !template.includes('%s')) {
      Alert.alert('URLの形式', '検索URLには検索語の位置に %s を含めてください。例: https://example.com/search?q=%s');
      return;
    }
    searchEngineActions.addCustom(profileId, { name: name.trim(), searchUrl: template });
    setName('');
    setUrl('');
    haptics.success();
  };

  return (
    <ScreenContainer title="検索エンジン" subtitle="このプロファイルのみに適用されます">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <RowGroup title="既定の検索エンジン">
          {engines.map((item, index) => (
            <Row
              key={item.id}
              label={item.name}
              detail={item.custom ? 'カスタム' : undefined}
              isFirst={index === 0}
              isLast={index === engines.length - 1}
              onPress={() => {
                haptics.select();
                searchEngineActions.setDefault(profileId, item.id);
              }}
              trailing={
                <View style={styles.trailing}>
                  {currentId === item.id ? (
                    <Symbol name="checkmark" size={16} color={palette.accent} weight="bold" fallback="v" />
                  ) : null}
                  {item.custom ? (
                    <Pressable
                      accessibilityLabel="削除"
                      hitSlop={8}
                      onPress={() => searchEngineActions.removeCustom(profileId, item.id)}
                    >
                      <Symbol name="trash" size={15} color={palette.danger} fallback="T" />
                    </Pressable>
                  ) : null}
                </View>
              }
            />
          ))}
        </RowGroup>

        <RowGroup
          title="カスタム検索エンジン"
          footer="検索語を挿入する場所に %s を記述してください。追加すると既定のエンジンの一覧に表示されます。"
        >
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="名前（例: 事例検索）"
            placeholderTextColor={palette.textTertiary}
            style={[styles.input, { color: palette.text, backgroundColor: palette.card, borderColor: palette.separator }]}
          />
          <TextInput
            value={url}
            onChangeText={setUrl}
            placeholder="https://example.com/search?q=%s"
            placeholderTextColor={palette.textTertiary}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={[styles.input, { color: palette.text, backgroundColor: palette.card, borderColor: palette.separator }]}
          />
        </RowGroup>

        <Pressable onPress={add} style={[styles.button, { backgroundColor: palette.accent }]}>
          <Text style={styles.buttonText}>追加</Text>
        </Pressable>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.seven,
    gap: Spacing.two,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  input: {
    height: 44,
    borderRadius: Radius.small,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    marginHorizontal: Spacing.two,
    marginVertical: Spacing.half,
    fontSize: FontSize.body,
  },
  button: {
    height: 48,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: FontSize.body,
  },
});
