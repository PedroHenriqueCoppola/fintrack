<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cards', function (Blueprint $table) {
            $table->string('closing_rule', 24)->default('fixed')->after('closing_day');
            $table->string('due_rule', 24)->default('fixed')->after('due_day');
        });

        DB::statement("alter table cards add constraint cards_closing_rule_check check (closing_rule in ('fixed', 'next_business_day', 'previous_business_day'))");
        DB::statement("alter table cards add constraint cards_due_rule_check check (due_rule in ('fixed', 'next_business_day', 'previous_business_day'))");
    }

    public function down(): void
    {
        DB::statement('alter table cards drop constraint if exists cards_due_rule_check');
        DB::statement('alter table cards drop constraint if exists cards_closing_rule_check');

        Schema::table('cards', function (Blueprint $table) {
            $table->dropColumn(['closing_rule', 'due_rule']);
        });
    }
};
