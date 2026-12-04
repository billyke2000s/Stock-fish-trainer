#include <jni.h>

#ifndef TRAINER_32_BIT
#include "local_taunts.h"

extern "C" JNIEXPORT jlong JNICALL
Java_uk_trainer_LocalTaunts_openModel(JNIEnv *env, jclass, jstring path) {
    const char *file = env->GetStringUTFChars(path, nullptr);
    if (!file) return 0;
    auto *model = load_model(file);
    env->ReleaseStringUTFChars(path, file);
    return reinterpret_cast<jlong>(model);
}

extern "C" JNIEXPORT void JNICALL
Java_uk_trainer_LocalTaunts_closeModel(JNIEnv *, jclass, jlong model) {
    free_model(reinterpret_cast<LocalModel *>(model));
}

extern "C" JNIEXPORT jbyteArray JNICALL
Java_uk_trainer_LocalTaunts_generate(JNIEnv *env, jclass, jlong model, jbyteArray input) {
    std::string prompt(env->GetArrayLength(input), '\0');
    env->GetByteArrayRegion(input, 0, prompt.size(), reinterpret_cast<jbyte *>(prompt.data()));
    if (env->ExceptionCheck()) return nullptr;
    auto text = generate_taunt(reinterpret_cast<LocalModel *>(model), prompt);
    jbyteArray result = env->NewByteArray(text.size());
    if (result) env->SetByteArrayRegion(result, 0, text.size(), reinterpret_cast<const jbyte *>(text.data()));
    return result;
}
#endif
