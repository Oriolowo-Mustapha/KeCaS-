using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace kecas.infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class _007_TripFarePricing : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "fare_kobo",
                table: "trips",
                type: "integer",
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_trips_fare_positive",
                table: "trips",
                sql: "fare_kobo IS NULL OR fare_kobo > 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_trips_fare_positive",
                table: "trips");

            migrationBuilder.DropColumn(
                name: "fare_kobo",
                table: "trips");
        }
    }
}
