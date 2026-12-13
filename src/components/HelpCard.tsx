import React from 'react';
import {Linking, Pressable, StyleSheet, Text, View} from 'react-native';
import {Icon} from './Icon';
import {colors, font, shadow} from '../theme';
import {HelpInfo} from '../api/types';
import {Locale} from '../i18n';

// Tarjeta de ayuda que va debajo de la respuesta del Compañero cuando el
// mensaje expresa riesgo. Los números y el enlace los decide el backend
// según el país de la persona (services/crisis.js): aquí solo se pintan.
//   · cada número es un botón que abre el marcador del teléfono;
//   · el enlace abre findahelpline.com con más líneas de su país.
export function HelpCard({help, locale}: {help: HelpInfo; locale: Locale}) {
  const en = locale === 'en';
  const call = (number: string) => Linking.openURL(`tel:${number}`).catch(() => {});
  const open = (url: string) => Linking.openURL(url).catch(() => {});

  return (
    <View testID="help-card" style={styles.card}>
      <Text style={styles.title}>{en ? "You don't have to go through this alone" : 'No tienes que pasar por esto a solas'}</Text>
      <Text style={styles.sub}>
        {en ? 'Talk to someone right now:' : 'Habla ahora con alguien:'}
      </Text>

      {help.lines.map(l => (
        <Pressable
          key={l.number}
          testID={`help-call-${l.number}`}
          accessibilityRole="button"
          accessibilityLabel={`${en ? 'Call' : 'Llamar al'} ${l.display}, ${l.label}`}
          onPress={() => call(l.number)}
          style={({pressed}) => [styles.line, pressed && {opacity: 0.7}]}>
          <View style={styles.phone}>
            <Icon name="phone" size={18} color="#fff" />
          </View>
          <View style={{flex: 1}}>
            <Text style={styles.number}>{l.display}</Text>
            <Text style={styles.label}>{l.label}</Text>
          </View>
          <Text style={styles.callText}>{en ? 'Call' : 'Llamar'}</Text>
        </Pressable>
      ))}

      {help.link && (
        <Pressable
          testID="help-link"
          accessibilityRole="link"
          onPress={() => open(help.link!.url)}
          style={({pressed}) => [styles.link, pressed && {opacity: 0.7}]}>
          <Text style={styles.linkText}>{help.link.label}</Text>
          <Icon name="arrowRight" size={16} color={colors.roseInk} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 8,
    marginBottom: 14,
    maxWidth: '88%',
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.petal,
    padding: 16,
    gap: 10,
    ...shadow.rest,
  },
  title: {fontFamily: font.display, fontSize: 18, color: colors.ink},
  sub: {fontFamily: font.body, fontSize: 13.5, color: colors.earth, marginTop: -4},
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.blush,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  phone: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: colors.rose,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: {fontFamily: font.body, fontSize: 17, fontWeight: '600', color: colors.ink},
  label: {fontFamily: font.body, fontSize: 12.5, color: colors.inkSoft},
  callText: {fontFamily: font.body, fontSize: 13.5, fontWeight: '600', color: colors.roseInk},
  link: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, paddingHorizontal: 4},
  linkText: {fontFamily: font.body, fontSize: 14, color: colors.roseInk, textDecorationLine: 'underline', flex: 1},
});
