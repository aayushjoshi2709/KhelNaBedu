// Google sends a phone back to the app on the client id turned around
// (com.googleusercontent.apps.<id>:/oauthredirect). Android has to register that
// scheme; iOS does not, as its sign-in sheet catches it by itself.
module.exports = ({ config }) => {
  const id = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID;
  if (!id) return config;
  return { ...config, android: { ...config.android, scheme: id.split('.').reverse().join('.') } };
};
