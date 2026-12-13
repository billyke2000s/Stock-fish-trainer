#include "local_taunts.h"
#include "llama.h"

#include <array>
#include <memory>
#include <mutex>
#include <thread>
#include <algorithm>

struct LocalModel {
    std::unique_ptr<llama_model, decltype(&llama_model_free)> model{nullptr, llama_model_free};
    std::unique_ptr<llama_context, decltype(&llama_free)> context{nullptr, llama_free};
};

namespace {
constexpr int context_size = 768;
constexpr int max_output_tokens = 32; // replies are 16 words at most
}

LocalModel *load_model(const char *path) {
    static std::once_flag backend;
    std::call_once(backend, llama_backend_init);
    auto local = std::make_unique<LocalModel>();
    auto settings = llama_model_default_params();
    settings.n_gpu_layers = 0;
    local->model.reset(llama_model_load_from_file(path, settings));
    if (!local->model) return nullptr;
    auto context = llama_context_default_params();
    context.n_ctx = context_size;
    context.n_batch = context_size;
    context.n_ubatch = 64;
    context.n_threads = std::clamp(static_cast<int>(std::thread::hardware_concurrency()) / 2, 2, 4);
    context.n_threads_batch = context.n_threads;
    local->context.reset(llama_init_from_model(local->model.get(), context));
    return local->context ? local.release() : nullptr;
}

void free_model(LocalModel *model) {
    delete model;
}

std::string generate_taunt(LocalModel *model, const std::string &prompt) {
    auto *ctx = model->context.get();
    const auto *vocab = llama_model_get_vocab(model->model.get());
    std::array<llama_token, context_size - max_output_tokens> input;
    const int count = llama_tokenize(vocab, prompt.data(), prompt.size(), input.data(), input.size(), false, true);
    if (count <= 0) return {};
    llama_memory_clear(llama_get_memory(ctx), false);
    if (llama_decode(ctx, llama_batch_get_one(input.data(), count)) != 0) return {};

    std::unique_ptr<llama_sampler, decltype(&llama_sampler_free)> sampler{
        llama_sampler_chain_init(llama_sampler_chain_default_params()), llama_sampler_free
    };
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_penalties(32, 1.15f, 0.0f, 0.0f));
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_top_k(40));
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_top_p(0.95f, 1));
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_temp(0.9f));
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_dist(LLAMA_DEFAULT_SEED));

    std::string line;
    for (int i = 0; i < max_output_tokens; ++i) {
        auto token = llama_sampler_sample(sampler.get(), ctx, -1);
        if (llama_vocab_is_eog(vocab, token)) break;
        char text[256];
        const int size = llama_token_to_piece(vocab, token, text, sizeof(text), 0, false);
        if (size < 0) break;
        line.append(text, size);
        const auto start = line.find_first_not_of(" \t\r\n");
        if (start != std::string::npos) {
            const auto end = line.find_first_of("\r\n", start + 1);
            if (end != std::string::npos) return line.substr(start, end - start);
        }
        if (i + 1 < max_output_tokens && llama_decode(ctx, llama_batch_get_one(&token, 1)) != 0) return {};
    }
    return line;
}
